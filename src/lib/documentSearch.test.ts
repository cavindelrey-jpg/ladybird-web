import { describe, expect, it } from 'vitest';
import {
  extractDocxText,
  extractQuestionsFromText,
  rankPastQuestionResults,
} from './documentSearch';
import type { AcademicContent } from '../types/models';

function buildDocxZip(xmlContent: string): ArrayBuffer {
  const encoder = new TextEncoder();
  const nameBytes = encoder.encode('word/document.xml');
  const dataBytes = encoder.encode(xmlContent);

  const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint32(18, dataBytes.length, true);
  lv.setUint32(22, dataBytes.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  local.set(dataBytes, 30 + nameBytes.length);

  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint32(20, dataBytes.length, true);
  cv.setUint32(24, dataBytes.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  central.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, local.length, true);

  const out = new Uint8Array(local.length + central.length + eocd.length);
  out.set(local, 0);
  out.set(central, local.length);
  out.set(eocd, local.length + central.length);
  return out.buffer;
}

const makeItem = (id: string, title: string): AcademicContent => ({
  id,
  title,
  description: '',
  thumbnail_url: null,
  file_url: null,
  content_type: 'pastPaper',
  subject: 'Physics',
  level: 'A-Level',
  exam_board: 'GCE',
  year: 2024,
  folder_id: null,
  institution_id: null,
  uploaded_by: null,
  uploader_name: 'Admin',
  file_size_bytes: 1024,
  upload_date: '2026-01-01T00:00:00Z',
  tags: [],
  views: 0,
  downloads: 0,
  solution_file_url: null,
  solution_title: null,
  solution_file_size_bytes: null,
});

describe('documentSearch', () => {
  it('extracts text from .docx Word documents and ranks full-text phrase matches', async () => {
    const docx = buildDocxZip(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>1. Calculate the angular velocity of a flywheel undergoing simple harmonic motion.</w:t></w:r></w:p></w:body></w:document>',
    );
    const text = await extractDocxText(docx);
    expect(text).toContain('Calculate the angular velocity');

    const p1 = makeItem('p1', 'GCE Physics 2024 Paper 1');
    const p2 = makeItem('p2', 'GCE Physics 2023 Paper 2');

    const ranked = rankPastQuestionResults([p1, p2], 'angular velocity', {
      p1: text,
      p2: 'Electric circuits and Ohm law.',
    });

    expect(ranked).toHaveLength(1);
    expect(ranked[0].item.id).toBe('p1');
    expect(ranked[0].snippet.toLowerCase()).toContain('angular velocity');
  });

  it('extracts numbered MCQ questions from document text', () => {
    const raw = `
1. Calculate the angular velocity for a period of 2 seconds.
A) pi rad/s  B) 2pi rad/s  C) 0.5 rad/s  D) 4 rad/s
2. State Newton's second law of motion.
A) F = ma  B) V = IR  C) E = mc2  D) P = IV
    `;
    const qs = extractQuestionsFromText(raw);
    expect(qs).toHaveLength(2);
    expect(qs[0].prompt).toContain('angular velocity');
    expect(qs[0].options[0]).toBe('pi rad/s');
    expect(qs[1].prompt).toContain("Newton's second law");
  });
});
