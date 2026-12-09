import { describe, expect, it } from 'vitest';
import {
  buildXlsxBytes,
  decodeCsv,
  encodeCsv,
  normalizeHeaderKey,
  parseXlsxBytes,
} from './excelUtils';

describe('CFPMI Excel (.xlsx) & CSV Utilities', () => {
  it('round-trips a genuine .xlsx workbook (headers, unicode strings, numbers)', async () => {
    const headers = [
      'studentName',
      'classLevel',
      'subject',
      'sequence',
      'academicYear',
      'score',
      'maxScore',
    ];
    const rows = [
      ['Brice Ngono', 'Form 5', 'Mathematics', 't1s1', '2026', 16.5, 20],
      ['Loïc Kamga & Sons', 'Form 5', 'Physics', 't1s1', '2026', 18, 20],
    ];

    const bytes = buildXlsxBytes('Marks', headers, rows);
    // ZIP magic bytes PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const parsed = await parseXlsxBytes(bytes);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual(headers);
    expect(parsed[1]).toEqual([
      'Brice Ngono',
      'Form 5',
      'Mathematics',
      't1s1',
      '2026',
      '16.5',
      '20',
    ]);
    expect(parsed[2][0]).toBe('Loïc Kamga & Sons');
  });

  it('decodes UTF-8 BOM, quoted commas, and semicolon-delimited CSV', () => {
    const csv = encodeCsv([
      ['studentName', 'classLevel', 'score'],
      ['Ngono, Brice', 'Form 5', '17.5'],
    ]);
    const parsed = decodeCsv('\uFEFF' + csv);
    expect(parsed).toEqual([
      ['studentName', 'classLevel', 'score'],
      ['Ngono, Brice', 'Form 5', '17.5'],
    ]);

    const semiParsed = decodeCsv('studentName;classLevel;score\nMarie Claire;Form 4;19');
    expect(semiParsed[1]).toEqual(['Marie Claire', 'Form 4', '19']);
    expect(normalizeHeaderKey('Student Name')).toBe('studentname');
  });
});
