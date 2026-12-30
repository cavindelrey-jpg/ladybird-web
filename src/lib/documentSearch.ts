import type { AcademicContent } from '../types/models';
import type { QuizQuestion } from '../api/learningApi';

interface ZipEntry {
  name: string;
  compression: number;
  compressedSize: number;
  localHeaderOffset: number;
}

async function inflateRawBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  void writer.write(copy);
  void writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

function readZipCentralDirectory(buf: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.byteLength - 65557);
  for (let i = buf.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return new Map();

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let ptr = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < totalEntries && ptr + 46 <= buf.byteLength; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const compression = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(buf.subarray(ptr + 46, ptr + 46 + nameLen));
    entries.set(name, { name, compression, compressedSize, localHeaderOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Extracts readable text from a .docx Word archive buffer. */
export async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const buf = new Uint8Array(buffer);
  const entries = readZipCentralDirectory(buf);
  const docEntry = entries.get('word/document.xml');
  if (!docEntry) return '';

  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const off = docEntry.localHeaderOffset;
  if (view.getUint32(off, true) !== 0x04034b50) return '';
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const start = off + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + docEntry.compressedSize);
  const bytes =
    docEntry.compression === 0
      ? raw
      : docEntry.compression === 8
        ? await inflateRawBytes(raw)
        : new Uint8Array(0);

  const xml = new TextDecoder('utf-8').decode(bytes);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const paras = Array.from(doc.getElementsByTagName('w:p'));
  return paras
    .map((p) =>
      Array.from(p.getElementsByTagName('w:t'))
        .map((t) => t.textContent ?? '')
        .join('')
        .trim(),
    )
    .filter(Boolean)
    .join('\n');
}

export interface EpubChapter {
  title: string;
  paragraphs: string[];
}

async function readZipEntryText(
  buf: Uint8Array,
  entry: ZipEntry,
): Promise<string> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const off = entry.localHeaderOffset;
  if (view.getUint32(off, true) !== 0x04034b50) return '';
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const start = off + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + entry.compressedSize);
  const bytes =
    entry.compression === 0
      ? raw
      : entry.compression === 8
        ? await inflateRawBytes(raw)
        : new Uint8Array(0);
  return new TextDecoder('utf-8').decode(bytes);
}

/** Extracts readable chapters from an .epub archive buffer. */
export async function extractEpubChapters(
  buffer: ArrayBuffer,
): Promise<EpubChapter[]> {
  const buf = new Uint8Array(buffer);
  const entries = readZipCentralDirectory(buf);
  const parser = new DOMParser();

  let opfPath = '';
  const containerEntry = entries.get('META-INF/container.xml');
  if (containerEntry) {
    const cXml = await readZipEntryText(buf, containerEntry);
    const cDoc = parser.parseFromString(cXml, 'application/xml');
    const rf = cDoc.getElementsByTagName('rootfile')[0];
    opfPath = rf?.getAttribute('full-path') ?? '';
  }

  const baseDir = opfPath.includes('/')
    ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1)
    : '';
  const spinePaths: string[] = [];

  if (opfPath && entries.has(opfPath)) {
    const opfXml = await readZipEntryText(buf, entries.get(opfPath)!);
    const opfDoc = parser.parseFromString(opfXml, 'application/xml');
    const manifest = new Map<string, string>();
    for (const item of Array.from(opfDoc.getElementsByTagName('item'))) {
      const id = item.getAttribute('id');
      const href = item.getAttribute('href');
      if (id && href) manifest.set(id, `${baseDir}${decodeURIComponent(href)}`);
    }
    for (const itemref of Array.from(opfDoc.getElementsByTagName('itemref'))) {
      const idref = itemref.getAttribute('idref');
      if (idref && manifest.has(idref)) {
        spinePaths.push(manifest.get(idref)!);
      }
    }
  }

  if (spinePaths.length === 0) {
    spinePaths.push(
      ...Array.from(entries.keys())
        .filter((k) => /\.(x?html?)$/i.test(k))
        .sort(),
    );
  }

  const chapters: EpubChapter[] = [];
  for (let i = 0; i < spinePaths.length; i++) {
    const entry = entries.get(spinePaths[i]);
    if (!entry) continue;
    const html = await readZipEntryText(buf, entry);
    const doc = parser.parseFromString(html, 'text/html');
    const heading =
      doc.querySelector('h1, h2, h3, title')?.textContent?.trim() ||
      `Section ${chapters.length + 1}`;
    const paras = Array.from(
      doc.querySelectorAll('h1, h2, h3, h4, p, li, blockquote'),
    )
      .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter((t) => t.length > 0);
    if (paras.length > 0) {
      chapters.push({ title: heading, paragraphs: paras });
    }
  }
  return chapters;
}

/**
 * Checks that extracted text looks like genuine human-readable prose rather than
 * raw PDF font encoding / binary stream gibberish.
 */
function isReadableProse(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 8) return false;
  const validChars = (
    trimmed.match(
      /[a-zA-Z0-9\s.,?!;:'"()[\]{}=+\-*/%^<>°λθΩμπαβγΔΣπ√±×÷&@#_]/g,
    ) ?? []
  ).length;
  if (validChars / trimmed.length < 0.78) return false;
  const words = trimmed.split(/\s+/).filter((w) => /[a-zA-Z]{2,}/.test(w));
  return words.length >= 2;
}

/**
 * Best-effort client-side PDF text extractor: reads uncompressed text runs
 * (`Tj`/`TJ` operators) and rejects font-encoded / binary gibberish.
 */
export async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin = new TextDecoder('latin1').decode(bytes);
  const chunks: string[] = [];

  const collectParenStrings = (source: string) => {
    const matches = source.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g);
    for (const m of matches) {
      const cleaned = m[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\([()\\])/g, '$1')
        .trim();
      if (isReadableProse(cleaned)) {
        chunks.push(cleaned);
      }
    }
    const tjArrays = source.matchAll(/\[([^\]]+)\]\s*TJ/g);
    for (const arr of tjArrays) {
      const inner = Array.from(arr[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g))
        .map((x) => x[1].replace(/\\([()\\])/g, '$1'))
        .join('');
      if (isReadableProse(inner)) {
        chunks.push(inner.trim());
      }
    }
  };

  collectParenStrings(latin);

  // Decompress zlib FlateDecode streams if browser supports deflate
  if (typeof DecompressionStream !== 'undefined') {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let count = 0;
    for (const match of latin.matchAll(streamRegex)) {
      if (count >= 200) break;
      count++;
      const startOffset = (match.index ?? 0) + match[0].indexOf(match[1]);
      const streamBytes = bytes.subarray(startOffset, startOffset + match[1].length);
      if (streamBytes.length < 6 || streamBytes.length > 350_000) continue;
      try {
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        const copy = new Uint8Array(streamBytes.byteLength);
        copy.set(streamBytes);
        void writer.write(copy);
        void writer.close();
        const inflated = await new Response(ds.readable).arrayBuffer();
        const decoded = new TextDecoder('latin1').decode(inflated);
        collectParenStrings(decoded);
      } catch {
        // Not a zlib stream or unsupported filter — skip cleanly
      }
    }
  }

  const joined = chunks.join(' ').replace(/\s+/g, ' ').trim();
  return isReadableProse(joined) ? joined : '';
}

export interface ExtractedPage {
  page: number;
  text: string;
}

export interface ExtractedDocument {
  text: string;
  pages: ExtractedPage[];
}

const LOCAL_PDFJS_ESM = '/vendor/pdfjs/pdf.min.mjs';
const LOCAL_PDFJS_WORKER = '/vendor/pdfjs/pdf.worker.min.mjs';
const PDFJS_ESM_URL =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER_URL =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const TESSERACT_ESM_URL =
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js';

/**
 * Extracts readable text page-by-page using the app's local PDF.js bundle
 * (/vendor/pdfjs/pdf.min.mjs), with Tesseract.js OCR fallback for scanned
 * image pages and pure-JS stream fallback offline.
 */
export async function extractPdfPages(
  buffer: ArrayBuffer,
): Promise<ExtractedDocument> {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      let pdfjs: {
        GlobalWorkerOptions: { workerSrc: string };
        getDocument: (opts: { data: Uint8Array }) => {
          promise: Promise<{
            numPages: number;
            getPage: (n: number) => Promise<{
              getTextContent: () => Promise<{
                items: Array<{ str?: string; hasEOL?: boolean }>;
              }>;
              getViewport: (opts: { scale: number }) => {
                width: number;
                height: number;
              };
              render: (opts: {
                canvasContext: CanvasRenderingContext2D;
                viewport: { width: number; height: number };
              }) => { promise: Promise<void> };
            }>;
          }>;
        };
      };

      try {
        pdfjs = (await import(/* @vite-ignore */ LOCAL_PDFJS_ESM)) as typeof pdfjs;
        if (pdfjs.GlobalWorkerOptions) {
          pdfjs.GlobalWorkerOptions.workerSrc = LOCAL_PDFJS_WORKER;
        }
      } catch {
        pdfjs = (await import(/* @vite-ignore */ PDFJS_ESM_URL)) as typeof pdfjs;
        if (!(globalThis as Record<string, unknown>).pdfjsWorker) {
          try {
            (globalThis as Record<string, unknown>).pdfjsWorker = await import(
              /* @vite-ignore */ PDFJS_WORKER_URL
            );
          } catch {
            // Fall through
          }
        }
      }
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
      const pages: ExtractedPage[] = [];
      let ocrWorker: {
        recognize: (canvas: HTMLCanvasElement) => Promise<{
          data: { text: string };
        }>;
        terminate: () => Promise<void>;
      } | null = null;

      try {
        const maxPages = Math.min(doc.numPages, 40);
        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          const page = await doc.getPage(pageNum);
          const content = await page.getTextContent();
          let pageText = content.items
            .map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : ' '))
            .join('')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();

          // Scanned page fallback via OCR (cap OCR at first 12 pages)
          if (pageText.replace(/\s+/g, '').length < 25 && pageNum <= 12) {
            try {
              const viewport = page.getViewport({ scale: 1.6 });
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(viewport.width);
              canvas.height = Math.round(viewport.height);
              const ctx = canvas.getContext('2d');
              if (ctx) {
                await page.render({ canvasContext: ctx, viewport }).promise;
                if (!ocrWorker) {
                  const tess = (await import(
                    /* @vite-ignore */ TESSERACT_ESM_URL
                  )) as {
                    createWorker: (lang: string) => Promise<typeof ocrWorker>;
                  };
                  ocrWorker = await tess.createWorker('eng');
                }
                if (ocrWorker) {
                  const res = await ocrWorker.recognize(canvas);
                  if (res?.data?.text?.trim()) {
                    pageText = res.data.text.trim();
                  }
                }
              }
            } catch {
              // OCR unavailable — continue with whatever text was extracted
            }
          }

          if (pageText) {
            pages.push({ page: pageNum, text: pageText });
          }
        }
      } finally {
        if (ocrWorker) {
          await ocrWorker.terminate().catch(() => {});
        }
      }

      const combined = pages.map((p) => p.text).join('\n\n').trim();
      if (combined) {
        return { text: combined, pages };
      }
    } catch {
      // PDF.js CDN unavailable or Node test environment — fall through to pure-JS extractor
    }
  }

  const fallback = await extractPdfText(buffer);
  return {
    text: fallback,
    pages: fallback ? [{ page: 1, text: fallback }] : [],
  };
}

export async function extractDocumentWithPagesFromUrl(
  url: string | null | undefined,
): Promise<ExtractedDocument> {
  if (!url) return { text: '', pages: [] };
  try {
    const res = await fetch(url);
    if (!res.ok) return { text: '', pages: [] };
    const lower = url.split('?')[0].toLowerCase();
    if (lower.endsWith('.docx')) {
      const text = await extractDocxText(await res.arrayBuffer());
      return { text, pages: text ? [{ page: 1, text }] : [] };
    }
    if (lower.endsWith('.pdf')) {
      return await extractPdfPages(await res.arrayBuffer());
    }
    if (/\.(txt|md|csv|html?)$/i.test(lower)) {
      const text = await res.text();
      return { text, pages: text ? [{ page: 1, text }] : [] };
    }
    return { text: '', pages: [] };
  } catch {
    return { text: '', pages: [] };
  }
}

export async function extractDocumentTextFromUrl(
  url: string | null | undefined,
): Promise<string> {
  const res = await extractDocumentWithPagesFromUrl(url);
  return res.text;
}

export interface SearchOccurrence {
  page: number | null;
  snippet: string;
}

export interface RankedSearchResult {
  item: AcademicContent;
  score: number;
  snippet: string;
  pageNumber: number | null;
  occurrences: SearchOccurrence[];
  matchedTerms: string[];
  extractedText: string;
}

function buildSnippetAround(source: string, idx: number): string {
  const start = Math.max(0, idx - 70);
  const end = Math.min(source.length, idx + 190);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < source.length ? '…' : '';
  return `${prefix}${source.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function rankPastQuestionResults(
  items: AcademicContent[],
  query: string,
  extractedTextById: Record<string, string> = {},
  extractedPagesById: Record<string, ExtractedPage[]> = {},
): RankedSearchResult[] {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return [];

  const tokens = Array.from(
    new Set(
      cleanQuery
        .split(/\s+/)
        .map((t) => t.replace(/[^a-z0-9']/g, ''))
        .filter((t) => t.length >= 2),
    ),
  );

  const results: RankedSearchResult[] = [];

  for (const item of items) {
    if ((item.tags ?? []).includes('__trashed__')) continue;
    const bodyText = (
      extractedTextById[item.id] ??
      item.extracted_text ??
      ''
    ).trim();
    const pages =
      extractedPagesById[item.id] ??
      item.extracted_pages ??
      (bodyText ? [{ page: 1, text: bodyText }] : []);

    const hasBody = bodyText.length >= 20;
    const searchTarget = hasBody
      ? bodyText
      : [
          item.title,
          item.subject,
          item.level,
          item.exam_board,
          item.year ? String(item.year) : '',
          item.description,
          ...(item.tags ?? []),
        ]
          .filter(Boolean)
          .join(' ');

    const lowerTarget = searchTarget.toLowerCase();
    let score = 0;
    const matchedTerms: string[] = [];

    if (lowerTarget.includes(cleanQuery)) {
      score += hasBody ? 80 : 25;
    }

    for (const tok of tokens) {
      if (lowerTarget.includes(tok)) {
        matchedTerms.push(tok);
        score += hasBody ? 20 : 8;
      }
    }

    if (score === 0) continue;

    // Collect page-level occurrences ("A Search of Ice and Fire" style)
    const occurrences: SearchOccurrence[] = [];
    for (const pg of pages) {
      const lowerPg = pg.text.toLowerCase();
      let idx = lowerPg.indexOf(cleanQuery);
      if (idx < 0 && matchedTerms.length > 0) {
        idx = lowerPg.indexOf(matchedTerms[0]);
      }
      if (idx >= 0) {
        occurrences.push({
          page: pg.page,
          snippet: buildSnippetAround(pg.text, idx),
        });
        if (occurrences.length >= 5) break;
      }
    }

    const anchorIdx =
      lowerTarget.indexOf(cleanQuery) >= 0
        ? lowerTarget.indexOf(cleanQuery)
        : matchedTerms.length > 0
          ? lowerTarget.indexOf(matchedTerms[0])
          : 0;
    const primarySnippet =
      occurrences[0]?.snippet ?? buildSnippetAround(searchTarget, anchorIdx);

    results.push({
      item,
      score: score + occurrences.length * 5,
      snippet: primarySnippet,
      pageNumber: occurrences[0]?.page ?? null,
      occurrences,
      matchedTerms: matchedTerms.length > 0 ? matchedTerms : [cleanQuery],
      extractedText: bodyText,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

/**
 * Extracts structured QuizQuestion items from raw past-paper text (supports
 * numbered questions `1.`, `Q1.`, and A/B/C/D options).
 */
export function extractQuestionsFromText(rawText: string): QuizQuestion[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Split into blocks starting with "1.", "2.", "Q1", "Question 1"
  const blocks = normalized
    .split(/(?=(?:^|\n)\s*(?:Q(?:uestion)?\s*\d+[.:)]|\d{1,2}[.)]\s+))/i)
    .map((b) => b.trim())
    .filter((b) => b.length >= 8);

  const questions: QuizQuestion[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    // Extract A/B/C/D options if present
    const optMatches = Array.from(
      block.matchAll(/(?:^|\s)([A-D])[.)]\s+([^\n]+?)(?=(?:\s+[A-D][.)]\s+|\n|$))/g),
    );
    let prompt = block
      .replace(/^(?:Q(?:uestion)?\s*\d+[.:)]|\d{1,2}[.)])\s*/i, '')
      .trim();

    const options = ['', '', '', ''];
    if (optMatches.length >= 2) {
      const firstOptIdx = block.search(/(?:^|\s)[A-D][.)]\s+/);
      if (firstOptIdx > 0) {
        prompt = block
          .slice(0, firstOptIdx)
          .replace(/^(?:Q(?:uestion)?\s*\d+[.:)]|\d{1,2}[.)])\s*/i, '')
          .trim();
      }
      for (const m of optMatches) {
        const idx = m[1].charCodeAt(0) - 65;
        if (idx >= 0 && idx < 4) {
          options[idx] = m[2].trim();
        }
      }
    }

    if (!prompt) continue;
    questions.push({
      id: `ext-${Date.now()}-${i + 1}`,
      prompt,
      options,
      correctIndex: 0,
      explanation: '',
    });
  }

  if (questions.length === 0 && normalized.length >= 8) {
    questions.push({
      id: `ext-${Date.now()}-1`,
      prompt: normalized.slice(0, 400),
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
    });
  }

  return questions;
}
