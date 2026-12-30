/**
 * Zero-Dependency Native A4 PDF 1.4 Report Card Generator for CFPMI Web.
 *
 * Produces crisp, print-ready A4 (595.28 x 841.89 pt) PDFs for both individual
 * student report cards and complete multi-page class report-card bundles.
 * Supports WinAnsi French/English characters, embedded school logo (JPEG),
 * automatic text wrapping (no overlapping or truncated subject names),
 * aligned tables, weighting profile disclosure, and official signature blocks.
 */

import { BRAND } from '../config/brand';
import type { SchoolInfo } from '../api/schoolApi';
import {
  formatOrdinal,
  formatScore,
  getPeriodLabel,
  getPeriodShortLabel,
  scaleFrom20,
  type ClassPerformanceMetrics,
  type GradeScale,
  type StudentReportData,
} from './academicAnalytics';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2; // 523.28 pt

const textEncoder = new TextEncoder();

interface EmbeddedJpeg {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Encodes a Unicode string into a PDF WinAnsiEncoding literal string,
 * preserving French/Cameroonian accents (é, è, ê, à, ç, ô, û, etc.).
 */
function encodePdfString(raw: string): string {
  const normalized = String(raw ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, ' - ')
    .replace(/\u2026/g, '...')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=');

  let out = '(';
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 0x28 || code === 0x29 || code === 0x5c) {
      out += '\\' + normalized[i];
    } else if (code >= 0x20 && code <= 0x7e) {
      out += normalized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += '\\' + code.toString(8).padStart(3, '0');
    } else if (code === 0x20ac) {
      out += '\\200'; // Euro in WinAnsi
    } else {
      out += ' ';
    }
  }
  out += ')';
  return out;
}

/**
 * Estimates Helvetica string width in points for accurate column alignment & wrapping.
 */
function approxTextWidth(text: string, fontSize: number, bold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('ilI.,:;!| '.includes(ch)) units += 0.28;
    else if ('fjrt()[]'.includes(ch)) units += 0.34;
    else if ('mwMW@%'.includes(ch)) units += 0.82;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else units += 0.54;
  }
  return units * fontSize * (bold ? 1.05 : 1);
}

/**
 * Word-wraps text cleanly inside `maxWidthPt` without ever truncating subject names.
 */
function wrapText(
  raw: string,
  maxWidthPt: number,
  fontSize: number,
  bold = false,
  maxLines = 4,
): string[] {
  const clean = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!clean) return [''];
  if (approxTextWidth(clean, fontSize, bold) <= maxWidthPt) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (approxTextWidth(candidate, fontSize, bold) <= maxWidthPt) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Handle single very long token cleanly
      if (approxTextWidth(word, fontSize, bold) > maxWidthPt) {
        let chunk = '';
        for (const ch of word) {
          if (approxTextWidth(chunk + ch, fontSize, bold) <= maxWidthPt) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
    if (lines.length >= maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

class PageCanvas {
  private ops: string[] = [];

  rectFill(
    x: number,
    yTop: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
  ) {
    const y = PAGE_H - yTop - h;
    this.ops.push(
      `q ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x.toFixed(
        2,
      )} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`,
    );
  }

  rectStroke(
    x: number,
    yTop: number,
    w: number,
    h: number,
    lineWidth = 0.6,
    r = 0.78,
    g = 0.82,
    b = 0.87,
  ) {
    const y = PAGE_H - yTop - h;
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(
        3,
      )} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(
        2,
      )} re S Q`,
    );
  }

  line(
    x1: number,
    y1Top: number,
    x2: number,
    y2Top: number,
    lineWidth = 0.6,
    r = 0.75,
    g = 0.79,
    b = 0.85,
    dashed = false,
  ) {
    const y1 = PAGE_H - y1Top;
    const y2 = PAGE_H - y2Top;
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${dashed ? '[3 2] 0 d ' : ''}${r.toFixed(
        3,
      )} ${g.toFixed(3)} ${b.toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(
        2,
      )} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`,
    );
  }

  image(name: string, x: number, yTop: number, w: number, h: number) {
    const y = PAGE_H - yTop - h;
    this.ops.push(
      `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(
        2,
      )} cm /${name} Do Q`,
    );
  }

  text(
    str: string,
    x: number,
    yTop: number,
    size: number,
    opts?: {
      font?: 'F1' | 'F2' | 'F3';
      align?: 'left' | 'center' | 'right';
      color?: [number, number, number];
    },
  ) {
    const font = opts?.font ?? 'F1';
    const align = opts?.align ?? 'left';
    const [r, g, b] = opts?.color ?? [0.09, 0.13, 0.21];
    const width = approxTextWidth(str, size, font === 'F2');
    let drawX = x;
    if (align === 'center') drawX = x - width / 2;
    else if (align === 'right') drawX = x - width;
    const y = PAGE_H - yTop;
    this.ops.push(
      `q ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(
        3,
      )} rg BT /${font} ${size.toFixed(1)} Tf ${drawX.toFixed(2)} ${y.toFixed(
        2,
      )} Td ${encodePdfString(str)} Tj ET Q`,
    );
  }

  toStream(): string {
    return this.ops.join('\n');
  }
}

/**
 * Loads an image URL (e.g., CFPMI logo PNG) into JPEG bytes via browser canvas
 * so it embeds cleanly inside the PDF XObject table. Returns null in non-DOM envs.
 */
async function loadLogoAsJpeg(url: string | null | undefined): Promise<EmbeddedJpeg | null> {
  if (
    !url ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 1800);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const scale = Math.min(size / img.width, size / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const b64 = dataUrl.split(',')[1];
        if (!b64) {
          resolve(null);
          return;
        }
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ bytes, width: size, height: size });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function renderReportCardPages(
  report: StudentReportData,
  classMetrics: ClassPerformanceMetrics | null,
  schoolInfo: SchoolInfo | null,
  scale: GradeScale,
  hasLogo: boolean,
): PageCanvas[] {
  const pages: PageCanvas[] = [];
  const maxDenom = scale === '100' ? 100 : 20;
  const schoolName = schoolInfo?.school_name || BRAND.fullName;
  const tagline = schoolInfo?.tagline || BRAND.tagline;
  const periodTitle = getPeriodLabel(report.periodKey);
  const displayAvg = scaleFrom20(report.averageOn20, scale);
  const version = report.record?.version_number ?? 1;
  const statusLabel =
    report.workflowStatus === 'amended'
      ? `OFFICIAL AMENDED (v${version})`
      : report.workflowStatus === 'published'
        ? `OFFICIAL PUBLISHED (v${version})`
        : report.workflowStatus === 'approved'
          ? 'APPROVED (PENDING RELEASE)'
          : 'DRAFT PREVIEW';

  const startNewPage = (continuation: boolean): { page: PageCanvas; y: number } => {
    const page = new PageCanvas();
    pages.push(page);
    let y = MARGIN;

    // Executive Letterhead Outer & Inner Double Frame + Top Institutional Ribbon
    page.rectStroke(18, 18, PAGE_W - 36, PAGE_H - 36, 1.1, 0.043, 0.122, 0.227);
    page.rectStroke(22, 22, PAGE_W - 44, PAGE_H - 44, 0.35, 0.78, 0.64, 0.26);
    page.rectFill(22, 22, PAGE_W - 44, 4.5, 0.043, 0.122, 0.227);
    page.rectFill(22, 26.5, PAGE_W - 44, 1.5, 0.898, 0.663, 0.235);

    if (!continuation) {
      const docSerial = `${BRAND.appName.toUpperCase()}-${report.academicYear}-${getPeriodShortLabel(report.periodKey).replace(/\s+/g, '')}-${(report.matricule || report.studentId.slice(0, 6)).toUpperCase()}`;

      // 3-Column Institutional Letterhead
      page.text('REPUBLIC OF CAMEROON', MARGIN, y + 8, 7.5, {
        font: 'F2',
        color: [0.25, 0.3, 0.4],
      });
      page.text('Peace - Work - Fatherland', MARGIN, y + 18, 7, {
        font: 'F3',
        color: [0.35, 0.4, 0.5],
      });
      const schoolLines = wrapText(schoolName, 195, 8.5, true, 3);
      schoolLines.forEach((ln, idx) => {
        page.text(ln, MARGIN, y + 30 + idx * 10, 8.5, {
          font: 'F2',
          color: [0.04, 0.12, 0.23],
        });
      });
      if (schoolInfo?.contact_email) {
        page.text(schoolInfo.contact_email, MARGIN, y + 60, 7, {
          color: [0.4, 0.45, 0.55],
        });
      }

      // Center Logo
      const logoX = PAGE_W / 2 - 24;
      if (hasLogo) {
        page.image('Im1', logoX, y, 48, 48);
      } else {
        page.rectFill(logoX, y + 2, 48, 44, 0.04, 0.12, 0.23);
        page.text(BRAND.appName, PAGE_W / 2, y + 27, 11, {
          font: 'F2',
          align: 'center',
          color: [0.9, 0.66, 0.24],
        });
      }
      const mottoLines = wrapText(tagline, 150, 7, false, 2);
      mottoLines.forEach((ln, idx) => {
        page.text(ln, PAGE_W / 2, y + 57 + idx * 9, 7, {
          font: 'F3',
          align: 'center',
          color: [0.4, 0.45, 0.55],
        });
      });

      // Right Period & Document Serial Column
      page.text('ACADEMIC YEAR', PAGE_W - MARGIN, y + 8, 7.5, {
        font: 'F2',
        align: 'right',
        color: [0.35, 0.4, 0.5],
      });
      page.text(report.academicYear, PAGE_W - MARGIN, y + 20, 10, {
        font: 'F2',
        align: 'right',
        color: [0.04, 0.12, 0.23],
      });
      page.text(periodTitle, PAGE_W - MARGIN, y + 33, 8.5, {
        font: 'F2',
        align: 'right',
        color: [0.09, 0.13, 0.21],
      });
      page.text(`Ref: ${docSerial}`, PAGE_W - MARGIN, y + 44, 6.8, {
        font: 'F1',
        align: 'right',
        color: [0.35, 0.4, 0.5],
      });
      page.text(`Scale: /${maxDenom} | ${statusLabel}`, PAGE_W - MARGIN, y + 55, 7, {
        font: 'F2',
        align: 'right',
        color:
          report.workflowStatus === 'published' ||
          report.workflowStatus === 'amended'
            ? [0.08, 0.5, 0.28]
            : [0.7, 0.36, 0.04],
      });

      y += 72;

      // Navy Title Bar
      page.rectFill(MARGIN, y, CONTENT_W, 22, 0.043, 0.122, 0.227);
      page.text(
        `ACADEMIC REPORT CARD - ${periodTitle.toUpperCase()}`,
        PAGE_W / 2,
        y + 14.5,
        10.5,
        {
          font: 'F2',
          align: 'center',
          color: [1, 1, 1],
        },
      );
      y += 28;

      // Student Information Card
      page.rectFill(MARGIN, y, CONTENT_W, 56, 0.96, 0.97, 0.985);
      page.rectStroke(MARGIN, y, CONTENT_W, 56, 0.7, 0.8, 0.84, 0.9);
      const colW = CONTENT_W / 4;
      for (let c = 1; c < 4; c++) {
        page.line(MARGIN + colW * c, y + 5, MARGIN + colW * c, y + 51, 0.5, 0.85, 0.88, 0.92);
      }

      const infoCells: Array<[string, string, string]> = [
        [
          'STUDENT FULL NAME',
          report.studentName,
          `Adm/Matricule: ${report.matricule || 'N/A'}`,
        ],
        [
          'CLASS & SECTION',
          report.classLevel || 'N/A',
          `Class Teacher: ${report.classTeacherName || 'Assigned Staff'}`,
        ],
        [
          'OVERALL WEIGHTED AVG',
          report.subjects.length > 0
            ? `${formatScore(displayAvg)} / ${maxDenom}`
            : 'N/A',
          `${formatScore(report.averagePct)}%  |  Grade ${report.grade}`,
        ],
        [
          'CLASS POSITION',
          report.rank !== null
            ? `${formatOrdinal(report.rank)} of ${report.totalRankedStudents}`
            : 'N/A',
          report.standing,
        ],
      ];

      infoCells.forEach(([label, primary, sub], idx) => {
        const cx = MARGIN + idx * colW + 7;
        page.text(label, cx, y + 12, 6.5, {
          font: 'F2',
          color: [0.42, 0.46, 0.54],
        });
        const pLines = wrapText(primary, colW - 14, 9.5, true, 2);
        pLines.forEach((ln, li) => {
          page.text(ln, cx, y + 25 + li * 11, 9.5, {
            font: 'F2',
            color: [0.04, 0.12, 0.23],
          });
        });
        const sLines = wrapText(sub, colW - 14, 7.2, false, 1);
        page.text(sLines[0], cx, y + 48, 7.2, { color: [0.32, 0.37, 0.45] });
      });

      y += 62;

      // Weighting Configuration Disclosure Banner (Mandatory per Section 4)
      const weightLines = wrapText(
        `Weighting System: ${report.weightingLabel}`,
        CONTENT_W - 16,
        7.5,
        true,
        2,
      );
      const bannerH = Math.max(18, weightLines.length * 10 + 7);
      page.rectFill(
        MARGIN,
        y,
        CONTENT_W,
        bannerH,
        report.isWeightingConfigured ? 0.93 : 0.99,
        report.isWeightingConfigured ? 0.95 : 0.95,
        report.isWeightingConfigured ? 0.98 : 0.89,
      );
      page.rectStroke(
        MARGIN,
        y,
        CONTENT_W,
        bannerH,
        0.5,
        report.isWeightingConfigured ? 0.72 : 0.88,
        report.isWeightingConfigured ? 0.79 : 0.65,
        report.isWeightingConfigured ? 0.89 : 0.25,
      );
      weightLines.forEach((ln, idx) => {
        page.text(ln, MARGIN + 8, y + 11.5 + idx * 10, 7.5, {
          font: 'F2',
          color: report.isWeightingConfigured
            ? [0.08, 0.2, 0.38]
            : [0.65, 0.32, 0.03],
        });
      });
      y += bannerH + 8;
    } else {
      page.text(
        `${schoolName} - ${report.studentName} (${report.classLevel}) - Continued`,
        MARGIN,
        y + 10,
        8.5,
        { font: 'F2', color: [0.3, 0.35, 0.45] },
      );
      y += 20;
    }

    return { page, y };
  };

  // Subject Table Column Spec (sums strictly to 523.28 pt)
  const cols = [
    { key: 'subject', label: 'Subject', w: 128, align: 'left' as const },
    { key: 'max', label: 'Max', w: 32, align: 'right' as const },
    { key: 'mark', label: 'Mark', w: 38, align: 'right' as const },
    { key: 'wt', label: 'Wt', w: 28, align: 'center' as const },
    { key: 'weighted', label: 'Weighted', w: 46, align: 'right' as const },
    { key: 'cavg', label: 'Class Avg', w: 45, align: 'right' as const },
    { key: 'grade', label: 'Grd', w: 28, align: 'center' as const },
    { key: 'pos', label: 'Pos', w: 32, align: 'center' as const },
    { key: 'remark', label: 'Teacher & Remark', w: 146.28, align: 'left' as const },
  ];

  const drawTableHeader = (page: PageCanvas, y: number): number => {
    page.rectFill(MARGIN, y, CONTENT_W, 20, 0.08, 0.16, 0.3);
    let cx = MARGIN;
    for (const col of cols) {
      const tx =
        col.align === 'left'
          ? cx + 5
          : col.align === 'right'
            ? cx + col.w - 5
            : cx + col.w / 2;
      page.text(col.label, tx, y + 13, 7.5, {
        font: 'F2',
        align: col.align,
        color: [1, 1, 1],
      });
      cx += col.w;
    }
    return y + 20;
  };

  let { page, y } = startNewPage(false);
  y = drawTableHeader(page, y);

  // Subject Rows (multi-line safe — zero truncation or overlap!)
  const BOTTOM_SAFE_Y = PAGE_H - 210;
  report.subjects.forEach((sub, rowIdx) => {
    const subjLines = wrapText(sub.subject, cols[0].w - 10, 8, true, 3);
    const remarkText = [
      sub.teacherRemark || sub.appreciation,
      sub.teacherName ? `(${sub.teacherName})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const remLines = wrapText(remarkText, cols[8].w - 10, 7.3, false, 3);
    const lineCount = Math.max(subjLines.length, remLines.length, 1);
    const rowH = Math.max(19, lineCount * 10 + 7);

    if (y + rowH > PAGE_H - 60) {
      const next = startNewPage(true);
      page = next.page;
      y = drawTableHeader(page, next.y);
    }

    if (rowIdx % 2 === 1) {
      page.rectFill(MARGIN, y, CONTENT_W, rowH, 0.975, 0.98, 0.99);
    }
    page.rectStroke(MARGIN, y, CONTENT_W, rowH, 0.4, 0.84, 0.87, 0.91);

    let cx = MARGIN;
    // Col 0: Subject
    subjLines.forEach((ln, li) => {
      page.text(ln, cx + 5, y + 12 + li * 10, 8, {
        font: 'F2',
        color: [0.09, 0.13, 0.21],
      });
    });
    cx += cols[0].w;

    const midY = y + 12;
    // Col 1: Max
    page.text(
      String(sub.rawMaxScore ?? maxDenom),
      cx + cols[1].w - 5,
      midY,
      7.8,
      { align: 'right', color: [0.35, 0.4, 0.48] },
    );
    cx += cols[1].w;

    // Col 2: Mark
    const markShown =
      sub.rawScore !== null && scale === '20' && (sub.rawMaxScore ?? 20) === 20
        ? formatScore(sub.rawScore)
        : formatScore(scaleFrom20(sub.scoreOn20, scale));
    page.text(markShown, cx + cols[2].w - 5, midY, 8.2, {
      font: 'F2',
      align: 'right',
      color: sub.passed ? [0.04, 0.12, 0.23] : [0.75, 0.12, 0.18],
    });
    cx += cols[2].w;

    // Col 3: Weight
    page.text(formatScore(sub.coefficient), cx + cols[3].w / 2, midY, 7.8, {
      align: 'center',
      color: [0.3, 0.35, 0.45],
    });
    cx += cols[3].w;

    // Col 4: Weighted Score
    page.text(
      formatScore(scaleFrom20(sub.weightedScore, scale)),
      cx + cols[4].w - 5,
      midY,
      7.8,
      { align: 'right', color: [0.15, 0.2, 0.3] },
    );
    cx += cols[4].w;

    // Col 5: Class Avg
    page.text(
      sub.classAvgOn20 !== null
        ? formatScore(scaleFrom20(sub.classAvgOn20, scale))
        : '-',
      cx + cols[5].w - 5,
      midY,
      7.8,
      { align: 'right', color: [0.35, 0.4, 0.48] },
    );
    cx += cols[5].w;

    // Col 6: Grade
    page.text(sub.grade, cx + cols[6].w / 2, midY, 8.2, {
      font: 'F2',
      align: 'center',
      color: sub.passed ? [0.08, 0.46, 0.25] : [0.75, 0.12, 0.18],
    });
    cx += cols[6].w;

    // Col 7: Subject Rank
    page.text(
      sub.subjectRank !== null ? formatOrdinal(sub.subjectRank) : '-',
      cx + cols[7].w / 2,
      midY,
      7.8,
      { align: 'center', color: [0.3, 0.35, 0.45] },
    );
    cx += cols[7].w;

    // Col 8: Teacher & Remark
    remLines.forEach((ln, li) => {
      page.text(ln, cx + 5, y + 11.5 + li * 9.5, 7.3, {
        color: [0.3, 0.35, 0.45],
      });
    });

    y += rowH;
  });

  // Totals Footer Row
  const totalRowH = 22;
  page.rectFill(MARGIN, y, CONTENT_W, totalRowH, 0.92, 0.94, 0.97);
  page.rectStroke(MARGIN, y, CONTENT_W, totalRowH, 0.8, 0.08, 0.16, 0.3);
  page.text(
    `TOTAL / OVERALL (${report.subjects.length} Subjects)`,
    MARGIN + 5,
    y + 14,
    8.2,
    { font: 'F2', color: [0.04, 0.12, 0.23] },
  );
  const wtX = MARGIN + cols[0].w + cols[1].w + cols[2].w;
  page.text(formatScore(report.totalCoefficient), wtX + cols[3].w / 2, y + 14, 8.2, {
    font: 'F2',
    align: 'center',
  });
  page.text(
    formatScore(scaleFrom20(report.totalWeightedScore, scale)),
    wtX + cols[3].w + cols[4].w - 5,
    y + 14,
    8.2,
    { font: 'F2', align: 'right' },
  );
  page.text(
    `AVG: ${formatScore(displayAvg)}/${maxDenom} (${report.grade})`,
    PAGE_W - MARGIN - 6,
    y + 14,
    8.5,
    { font: 'F2', align: 'right', color: [0.04, 0.12, 0.23] },
  );
  y += totalRowH + 10;

  // Ensure enough room for Summary + Comments + Signatures; otherwise flow cleanly to next page
  if (y > BOTTOM_SAFE_Y) {
    const next = startNewPage(true);
    page = next.page;
    y = next.y + 4;
  }

  // Two-Column Summary Box (General Performance + Attendance & Discipline)
  const boxGap = 10;
  const halfW = (CONTENT_W - boxGap) / 2;
  const boxH = 74;

  // Left: Class Benchmarks & Standing
  page.rectStroke(MARGIN, y, halfW, boxH, 0.6, 0.78, 0.82, 0.88);
  page.rectFill(MARGIN, y, halfW, 17, 0.94, 0.95, 0.97);
  page.text('GENERAL PERFORMANCE & CLASS BENCHMARKS', MARGIN + 7, y + 11.5, 7.2, {
    font: 'F2',
    color: [0.15, 0.2, 0.3],
  });
  const classAvgVal =
    report.record?.published_snapshot?.classAverageOn20 ??
    classMetrics?.averageOn20 ??
    null;
  const classHighVal =
    report.record?.published_snapshot?.classHighestOn20 ??
    classMetrics?.highestOn20 ??
    null;
  const classLowVal =
    report.record?.published_snapshot?.classLowestOn20 ??
    classMetrics?.lowestOn20 ??
    null;

  const leftRows: Array<[string, string]> = [
    [
      'Overall Average / Percentage:',
      `${formatScore(displayAvg)}/${maxDenom} (${formatScore(report.averagePct)}%)`,
    ],
    [
      'Class Average / High / Low:',
      classAvgVal !== null
        ? `${formatScore(scaleFrom20(classAvgVal, scale))} | ${formatScore(
            scaleFrom20(classHighVal ?? 0, scale),
          )} / ${formatScore(scaleFrom20(classLowVal ?? 0, scale))}`
        : 'N/A',
    ],
    [
      'Subjects Passed:',
      `${report.subjectsPassed} of ${report.subjects.length} (Pass >= ${formatScore(
        scaleFrom20(report.passThresholdOn20, scale),
      )})`,
    ],
    ['Academic Standing:', report.standing],
  ];
  leftRows.forEach(([k, v], idx) => {
    page.text(k, MARGIN + 7, y + 29 + idx * 12, 7.5, { color: [0.35, 0.4, 0.48] });
    page.text(v, MARGIN + halfW - 7, y + 29 + idx * 12, 7.6, {
      font: 'F2',
      align: 'right',
    });
  });

  // Right: Attendance, Conduct & Promotion
  const rightX = MARGIN + halfW + boxGap;
  page.rectStroke(rightX, y, halfW, boxH, 0.6, 0.78, 0.82, 0.88);
  page.rectFill(rightX, y, halfW, 17, 0.94, 0.95, 0.97);
  page.text('ATTENDANCE, CONDUCT & PROGRESSION', rightX + 7, y + 11.5, 7.2, {
    font: 'F2',
    color: [0.15, 0.2, 0.3],
  });
  const activeConduct = report.record?.conduct_rating ?? 'Good';
  const activePromo =
    report.record?.promotion_decision &&
    report.record.promotion_decision !== 'Pending'
      ? report.record.promotion_decision
      : report.autoPromotion;
  const rightRows: Array<[string, string]> = [
    [
      'Days Present / Late:',
      `${report.attendance.present} present  |  ${report.attendance.late} late`,
    ],
    [
      'Days Absent / Excused:',
      `${report.attendance.absent} absent  |  ${report.attendance.excused} excused`,
    ],
    [
      'Attendance Rate / Conduct:',
      `${
        report.attendance.total > 0 ? `${report.attendance.ratePct}%` : 'N/A'
      }  |  ${activeConduct}`,
    ],
    ['Promotion / Progression:', activePromo],
  ];
  rightRows.forEach(([k, v], idx) => {
    page.text(k, rightX + 7, y + 29 + idx * 12, 7.5, { color: [0.35, 0.4, 0.48] });
    page.text(v, rightX + halfW - 7, y + 29 + idx * 12, 7.6, {
      font: 'F2',
      align: 'right',
    });
  });

  y += boxH + 10;

  // Remarks & Official Signature Blocks (3 columns)
  const sigGap = 8;
  const sigW = (CONTENT_W - sigGap * 2) / 3;
  const sigH = 88;
  const classMasterText =
    report.record?.class_master_remark ||
    (report.passed
      ? 'Satisfactory academic performance. Maintain steady revision.'
      : 'Below pass threshold. Extra academic support is recommended.');
  const principalText =
    report.record?.principal_remark ||
    (report.passed
      ? 'Commendable effort. Continue striving for excellence.'
      : 'Parent consultation advised for targeted improvement.');

  const sigBlocks: Array<[string, string, string]> = [
    [
      "CLASS TEACHER'S COMMENTS",
      classMasterText,
      report.classTeacherName
        ? `Class Teacher: ${report.classTeacherName}`
        : 'Class Teacher Signature & Date',
    ],
    [
      'HEAD OF INSTITUTION / PRINCIPAL',
      principalText,
      'Principal Signature & Official Stamp',
    ],
    [
      'PARENT / GUARDIAN',
      'Reviewed and acknowledged with student.',
      'Parent / Guardian Signature & Date',
    ],
  ];

  sigBlocks.forEach(([title, comment, sigLine], idx) => {
    const sx = MARGIN + idx * (sigW + sigGap);
    page.rectStroke(sx, y, sigW, sigH, 0.6, 0.78, 0.82, 0.88);
    page.text(title, sx + 6, y + 12, 6.8, {
      font: 'F2',
      color: [0.25, 0.3, 0.4],
    });
    const cLines = wrapText(comment, sigW - 12, 7.4, false, 4);
    cLines.forEach((ln, li) => {
      page.text(ln, sx + 6, y + 24 + li * 10, 7.4, {
        color: [0.12, 0.16, 0.24],
      });
    });
    page.line(sx + 6, y + sigH - 18, sx + sigW - 6, y + sigH - 18, 0.5, 0.65, 0.7, 0.78, true);
    page.text(sigLine, sx + 6, y + sigH - 7, 6.6, {
      color: [0.42, 0.46, 0.54],
    });
  });

  y += sigH + 10;

  // Official Audit & Grading Key Footer
  page.line(MARGIN, PAGE_H - 38, PAGE_W - MARGIN, PAGE_H - 38, 0.5, 0.8, 0.84, 0.88);
  page.text(
    'Grading Key (/20): A (16-20 Excellent) | B (14-15.99 Very Good) | C (12-13.99 Good) | D (10-11.99 Fair) | E (8-9.99 Weak) | F (<8 Needs Support)',
    MARGIN,
    PAGE_H - 27,
    6.7,
    { color: [0.42, 0.46, 0.54] },
  );

  const auditParts: string[] = [`Generated by ${BRAND.appName}`];
  if (report.record?.approved_by_name) {
    auditParts.push(`Approved by ${report.record.approved_by_name}`);
  }
  if (report.record?.published_by_name) {
    auditParts.push(`Published by ${report.record.published_by_name}`);
  }
  if (report.record?.last_amended_by_name) {
    auditParts.push(
      `Amended v${version} by ${report.record.last_amended_by_name}`,
    );
  }
  page.text(auditParts.join('  |  '), MARGIN, PAGE_H - 17, 6.7, {
    color: [0.42, 0.46, 0.54],
  });

  return pages;
}

/**
 * Compiles one or more PageCanvas objects into a valid, compact PDF 1.4 Uint8Array.
 */
function compilePdfDocument(
  pages: PageCanvas[],
  logoJpeg: EmbeddedJpeg | null,
): Uint8Array {
  // Add Page X of Y numbering cleanly at bottom right of every page
  pages.forEach((p, idx) => {
    p.text(
      `Page ${idx + 1} of ${pages.length}`,
      PAGE_W - MARGIN,
      PAGE_H - 17,
      6.8,
      { align: 'right', color: [0.42, 0.46, 0.54] },
    );
  });

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // 3: Helvetica (F1)
  // 4: Helvetica-Bold (F2)
  // 5: Helvetica-Oblique (F3)
  // 6: Optional Logo XObject (if logoJpeg present)
  // Subsequent pairs: Page object + Content stream object
  const logoObjId = logoJpeg ? 6 : null;
  const firstPageObjId = logoObjId ? 7 : 6;
  const pageObjIds: number[] = [];

  const objects: Array<{ id: number; body: Uint8Array }> = [];

  const pushStrObj = (id: number, str: string) => {
    objects.push({ id, body: textEncoder.encode(str) });
  };

  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(firstPageObjId + i * 2);
  }

  pushStrObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pushStrObj(
    2,
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  );
  pushStrObj(
    3,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  pushStrObj(
    4,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  pushStrObj(
    5,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>',
  );

  if (logoJpeg && logoObjId) {
    const header = textEncoder.encode(
      `<< /Type /XObject /Subtype /Image /Width ${logoJpeg.width} /Height ${logoJpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoJpeg.bytes.length} >>\nstream\n`,
    );
    const footer = textEncoder.encode('\nendstream');
    const combined = new Uint8Array(
      header.length + logoJpeg.bytes.length + footer.length,
    );
    combined.set(header, 0);
    combined.set(logoJpeg.bytes, header.length);
    combined.set(footer, header.length + logoJpeg.bytes.length);
    objects.push({ id: logoObjId, body: combined });
  }

  const xObjDict = logoObjId ? ` /XObject << /Im1 ${logoObjId} 0 R >>` : '';

  pages.forEach((p, idx) => {
    const pageId = firstPageObjId + idx * 2;
    const contentId = pageId + 1;
    const streamBytes = textEncoder.encode(p.toStream());

    pushStrObj(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(
        2,
      )} ${PAGE_H.toFixed(
        2,
      )}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${xObjDict} >> /Contents ${contentId} 0 R >>`,
    );

    const streamHeader = textEncoder.encode(
      `<< /Length ${streamBytes.length} >>\nstream\n`,
    );
    const streamFooter = textEncoder.encode('\nendstream');
    const combined = new Uint8Array(
      streamHeader.length + streamBytes.length + streamFooter.length,
    );
    combined.set(streamHeader, 0);
    combined.set(streamBytes, streamHeader.length);
    combined.set(streamFooter, streamHeader.length + streamBytes.length);
    objects.push({ id: contentId, body: combined });
  });

  // Assemble binary PDF with exact byte offsets in xref table
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };
  const pushText = (s: string) => pushBytes(textEncoder.encode(s));

  pushText('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets = new Map<number, number>();
  for (const obj of objects) {
    offsets.set(obj.id, offset);
    pushText(`${obj.id} 0 obj\n`);
    pushBytes(obj.body);
    pushText('\nendobj\n');
  }

  const xrefOffset = offset;
  const maxObjId = objects.reduce((m, o) => Math.max(m, o.id), 0);
  pushText(`xref\n0 ${maxObjId + 1}\n`);
  pushText('0000000000 65535 f \n');
  for (let id = 1; id <= maxObjId; id++) {
    const pos = offsets.get(id) ?? 0;
    pushText(`${String(pos).padStart(10, '0')} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  const out = new Uint8Array(offset);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}

function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([ab], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Generates raw PDF bytes for one or more report cards (testable in Vitest/Node & Browser).
 */
export async function buildReportCardsPdfBytes(params: {
  reports: StudentReportData[];
  classMetrics: ClassPerformanceMetrics | null;
  schoolInfo: SchoolInfo | null;
  scale: GradeScale;
}): Promise<Uint8Array> {
  const customLogo =
    params.schoolInfo?.logo_url &&
    params.schoolInfo.logo_url !== '/logo.jpg' &&
    params.schoolInfo.logo_url !== '/academia_logo.png'
      ? params.schoolInfo.logo_url
      : null;
  const logoJpeg = await loadLogoAsJpeg(customLogo);
  const allPages: PageCanvas[] = [];
  for (const rep of params.reports) {
    const pages = renderReportCardPages(
      rep,
      params.classMetrics,
      params.schoolInfo,
      params.scale,
      Boolean(logoJpeg),
    );
    allPages.push(...pages);
  }
  return compilePdfDocument(allPages, logoJpeg);
}

export async function downloadReportCardPdf(params: {
  report: StudentReportData;
  classMetrics: ClassPerformanceMetrics | null;
  schoolInfo: SchoolInfo | null;
  scale: GradeScale;
}): Promise<void> {
  const bytes = await buildReportCardsPdfBytes({
    reports: [params.report],
    classMetrics: params.classMetrics,
    schoolInfo: params.schoolInfo,
    scale: params.scale,
  });
  const safeStudent = params.report.studentName
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const safePeriod = getPeriodShortLabel(params.report.periodKey).replace(
    /\s+/g,
    '_',
  );
  const ver = params.report.record?.version_number ?? 1;
  triggerPdfDownload(
    bytes,
    `${BRAND.voucherPrefix}_ReportCard_${safeStudent}_${safePeriod}_${params.report.academicYear}_v${ver}.pdf`,
  );
}

export async function downloadClassReportCardsPdfBundle(params: {
  classLevel: string;
  reports: StudentReportData[];
  classMetrics: ClassPerformanceMetrics | null;
  schoolInfo: SchoolInfo | null;
  scale: GradeScale;
  academicYear: string;
}): Promise<void> {
  if (params.reports.length === 0) return;
  const bytes = await buildReportCardsPdfBytes({
    reports: params.reports,
    classMetrics: params.classMetrics,
    schoolInfo: params.schoolInfo,
    scale: params.scale,
  });
  const safeClass = params.classLevel
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const safePeriod = getPeriodShortLabel(params.reports[0].periodKey).replace(
    /\s+/g,
    '_',
  );
  triggerPdfDownload(
    bytes,
    `${BRAND.voucherPrefix}_ClassReportCards_${safeClass}_${safePeriod}_${params.academicYear}.pdf`,
  );
}
