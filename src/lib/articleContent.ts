// Rich-text article content parser & serializer.
// Supports both Quill Delta JSON (used by CFPMI mobile & web) and Markdown-style text
// so articles render with full publication typography (headings, paragraphs, quotes,
// lists, inline formatting, links, code blocks, and embedded images).

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: string;
}

export type ArticleBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: InlineRun[] }
  | { type: 'paragraph'; runs: InlineRun[] }
  | { type: 'blockquote'; runs: InlineRun[] }
  | { type: 'list'; ordered: boolean; items: InlineRun[][] }
  | { type: 'code'; code: string }
  | { type: 'image'; url: string; caption?: string }
  | { type: 'divider' };

interface DeltaOp {
  insert?: unknown;
  attributes?: Record<string, unknown>;
}

/**
 * Parses inline markdown styling (**bold**, *italic*, `code`, [label](url)) into InlineRuns.
 */
export function parseInlineMarkdown(text: string): InlineRun[] {
  if (!text) return [];
  const runs: InlineRun[] = [];
  const pattern =
    /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      runs.push({ text: text.slice(lastIdx, match.index) });
    }
    if (match[2] !== undefined || match[3] !== undefined) {
      runs.push({ text: match[2] ?? match[3], bold: true });
    } else if (match[4] !== undefined || match[5] !== undefined) {
      runs.push({ text: match[4] ?? match[5], italic: true });
    } else if (match[6] !== undefined) {
      runs.push({ text: match[6], code: true });
    } else if (match[7] !== undefined && match[8] !== undefined) {
      runs.push({ text: match[7], link: match[8] });
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    runs.push({ text: text.slice(lastIdx) });
  }
  return runs;
}

function parsePlainMarkdownToBlocks(raw: string): ArticleBlock[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: ArticleBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal divider
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'divider' });
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    // Standalone image: ![caption](https://...)
    const imgMatch = /^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/.exec(trimmed);
    if (imgMatch) {
      blocks.push({
        type: 'image',
        caption: imgMatch[1].trim() || undefined,
        url: imgMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({
        type: 'heading',
        level,
        runs: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        runs: parseInlineMarkdown(quoteLines.join(' ')),
      });
      continue;
    }

    // Unordered list (- or * or •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: InlineRun[][] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^[-*•]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (1. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineRun[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Regular paragraph — merge consecutive non-empty plain lines until a blank line or structural marker
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^#{1,3}\s+/.test(next) ||
        next.startsWith('>') ||
        next.startsWith('```') ||
        /^[-*•]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        /^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      runs: parseInlineMarkdown(paraLines.join(' ')),
    });
  }

  return blocks;
}

function extractOps(delta: unknown): DeltaOp[] | null {
  if (!delta) return null;
  if (typeof delta === 'string') {
    const trimmed = delta.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return extractOps(JSON.parse(trimmed));
      } catch {
        return null;
      }
    }
    return null;
  }
  if (Array.isArray(delta)) {
    return delta.filter((op): op is DeltaOp => Boolean(op && typeof op === 'object'));
  }
  if (typeof delta === 'object' && 'ops' in delta && Array.isArray((delta as { ops?: unknown }).ops)) {
    return (delta as { ops: DeltaOp[] }).ops;
  }
  return null;
}

/**
 * Converts Quill Delta JSON (or plain/markdown fallback text) into structured
 * editorial blocks ready for rich publication rendering.
 */
export function parseArticleContent(bodyDelta: unknown, fallbackText = ''): ArticleBlock[] {
  const ops = extractOps(bodyDelta);

  if (!ops || ops.length === 0) {
    return parsePlainMarkdownToBlocks(fallbackText);
  }

  // If the delta is a single unformatted string insert (e.g. legacy web publish),
  // parse it with our markdown block parser so headings/paragraphs/lists look great!
  const hasRichDeltaFormatting = ops.some((op) => {
    if (op.attributes && Object.keys(op.attributes).length > 0) return true;
    if (op.insert && typeof op.insert === 'object') return true;
    return false;
  });

  if (!hasRichDeltaFormatting) {
    const joined = ops
      .map((op) => (typeof op.insert === 'string' ? op.insert : ''))
      .join('');
    return parsePlainMarkdownToBlocks(joined || fallbackText);
  }

  // Full Quill Delta line-by-line assembly
  interface RawLine {
    runs: InlineRun[];
    attrs: Record<string, unknown>;
  }

  const rawLines: RawLine[] = [];
  const blocks: ArticleBlock[] = [];
  let currentRuns: InlineRun[] = [];

  const flushRawLines = () => {
    if (rawLines.length === 0) return;

    let idx = 0;
    while (idx < rawLines.length) {
      const line = rawLines[idx];
      const listType = line.attrs.list;

      // Group consecutive list items of the same type
      if (listType === 'bullet' || listType === 'ordered') {
        const ordered = listType === 'ordered';
        const items: InlineRun[][] = [];
        while (idx < rawLines.length && rawLines[idx].attrs.list === listType) {
          if (rawLines[idx].runs.length > 0) {
            items.push(rawLines[idx].runs);
          }
          idx += 1;
        }
        if (items.length > 0) {
          blocks.push({ type: 'list', ordered, items });
        }
        continue;
      }

      // Group consecutive code-block lines
      if (line.attrs['code-block']) {
        const codeLines: string[] = [];
        while (idx < rawLines.length && rawLines[idx].attrs['code-block']) {
          codeLines.push(rawLines[idx].runs.map((r) => r.text).join(''));
          idx += 1;
        }
        blocks.push({ type: 'code', code: codeLines.join('\n') });
        continue;
      }

      // Skip blank spacer lines
      const plain = line.runs.map((r) => r.text).join('').trim();
      if (!plain) {
        idx += 1;
        continue;
      }

      const headerVal = Number(line.attrs.header ?? 0);
      if (headerVal >= 1 && headerVal <= 3) {
        blocks.push({
          type: 'heading',
          level: headerVal as 1 | 2 | 3,
          runs: line.runs,
        });
      } else if (line.attrs.blockquote) {
        blocks.push({
          type: 'blockquote',
          runs: line.runs,
        });
      } else {
        blocks.push({
          type: 'paragraph',
          runs: line.runs,
        });
      }
      idx += 1;
    }

    rawLines.length = 0;
  };

  for (const op of ops) {
    const attrs = op.attributes ?? {};

    // Embedded object (image, divider, etc.)
    if (op.insert && typeof op.insert === 'object') {
      const embed = op.insert as Record<string, unknown>;
      if (currentRuns.length > 0) {
        rawLines.push({ runs: currentRuns, attrs: {} });
        currentRuns = [];
      }
      flushRawLines();

      if (typeof embed.image === 'string' && embed.image.trim()) {
        blocks.push({
          type: 'image',
          url: embed.image.trim(),
          caption: typeof attrs.alt === 'string' ? attrs.alt : undefined,
        });
      } else if ('divider' in embed) {
        blocks.push({ type: 'divider' });
      }
      continue;
    }

    if (typeof op.insert !== 'string') continue;

    const segments = op.insert.split('\n');
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      if (seg.length > 0) {
        const run: InlineRun = { text: seg };
        if (attrs.bold) run.bold = true;
        if (attrs.italic) run.italic = true;
        if (attrs.underline) run.underline = true;
        if (attrs.strike) run.strike = true;
        if (attrs.code) run.code = true;
        if (typeof attrs.link === 'string' && attrs.link.trim()) {
          run.link = attrs.link.trim();
        }
        currentRuns.push(run);
      }
      // Every '\n' ends a line and carries the block-level attributes of this op
      if (s < segments.length - 1) {
        rawLines.push({ runs: currentRuns, attrs });
        currentRuns = [];
      }
    }
  }

  if (currentRuns.length > 0) {
    rawLines.push({ runs: currentRuns, attrs: {} });
  }
  flushRawLines();

  return blocks.length > 0 ? blocks : parsePlainMarkdownToBlocks(fallbackText);
}

/**
 * Converts Markdown-style editorial text into standard Quill Delta JSON ops,
 * ensuring compatibility with both the CFPMI web reader and Flutter mobile Quill viewer.
 */
export function markdownToQuillDelta(markdown: string): DeltaOp[] {
  const blocks = parsePlainMarkdownToBlocks(markdown);
  const ops: DeltaOp[] = [];

  const pushRuns = (runs: InlineRun[]) => {
    for (const run of runs) {
      const attributes: Record<string, unknown> = {};
      if (run.bold) attributes.bold = true;
      if (run.italic) attributes.italic = true;
      if (run.underline) attributes.underline = true;
      if (run.strike) attributes.strike = true;
      if (run.code) attributes.code = true;
      if (run.link) attributes.link = run.link;
      if (Object.keys(attributes).length > 0) {
        ops.push({ insert: run.text, attributes });
      } else {
        ops.push({ insert: run.text });
      }
    }
  };

  for (const block of blocks) {
    if (block.type === 'heading') {
      pushRuns(block.runs);
      ops.push({ insert: '\n', attributes: { header: block.level } });
    } else if (block.type === 'blockquote') {
      pushRuns(block.runs);
      ops.push({ insert: '\n', attributes: { blockquote: true } });
    } else if (block.type === 'list') {
      const listAttr = block.ordered ? 'ordered' : 'bullet';
      for (const item of block.items) {
        pushRuns(item);
        ops.push({ insert: '\n', attributes: { list: listAttr } });
      }
    } else if (block.type === 'code') {
      for (const line of block.code.split('\n')) {
        ops.push({ insert: line });
        ops.push({ insert: '\n', attributes: { 'code-block': true } });
      }
    } else if (block.type === 'image') {
      ops.push({
        insert: { image: block.url },
        ...(block.caption ? { attributes: { alt: block.caption } } : {}),
      });
      ops.push({ insert: '\n' });
    } else if (block.type === 'divider') {
      ops.push({ insert: '---\n' });
    } else {
      pushRuns(block.runs);
      ops.push({ insert: '\n\n' });
    }
  }

  return ops.length > 0 ? ops : [{ insert: `${markdown.trim()}\n` }];
}

function serializeRunsToMarkdown(runs: InlineRun[]): string {
  return runs
    .map((r) => {
      let out = r.text;
      if (r.code) out = `\`${out}\``;
      if (r.bold) out = `**${out}**`;
      if (r.italic) out = `*${out}*`;
      if (r.link) out = `[${out}](${r.link})`;
      return out;
    })
    .join('');
}

/**
 * Converts stored Quill Delta back into readable Markdown for editing in the article editor.
 */
export function deltaToEditableMarkdown(bodyDelta: unknown, fallbackText = ''): string {
  const blocks = parseArticleContent(bodyDelta, fallbackText);
  if (blocks.length === 0) return fallbackText;

  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
          return `${'#'.repeat(b.level)} ${serializeRunsToMarkdown(b.runs)}`;
        case 'blockquote':
          return `> ${serializeRunsToMarkdown(b.runs)}`;
        case 'list':
          return b.items
            .map((item, i) =>
              b.ordered
                ? `${i + 1}. ${serializeRunsToMarkdown(item)}`
                : `- ${serializeRunsToMarkdown(item)}`,
            )
            .join('\n');
        case 'code':
          return `\`\`\`\n${b.code}\n\`\`\``;
        case 'image':
          return `![${b.caption ?? 'Image'}](${b.url})`;
        case 'divider':
          return '---';
        case 'paragraph':
        default:
          return serializeRunsToMarkdown(b.runs);
      }
    })
    .join('\n\n');
}

export function estimateReadingTimeMinutes(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}
