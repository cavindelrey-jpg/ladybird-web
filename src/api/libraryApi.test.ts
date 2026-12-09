import { describe, expect, it } from 'vitest';
import { parseFilenameMetadata } from './libraryApi';

describe('parseFilenameMetadata', () => {
  it('extracts GCE A-Level past paper metadata and matches paired marking guide keys', () => {
    const question = parseFilenameMetadata(
      'GCE_A-Level_Physics_2025_Paper_2_Questions.pdf',
    );
    const solution = parseFilenameMetadata(
      'GCE_A-Level_Physics_2025_Paper_2_Marking_Guide.pdf',
    );

    expect(question.examBoard).toBe('GCE');
    expect(question.level).toBe('A-Level');
    expect(question.subject).toBe('Physics');
    expect(question.year).toBe(2025);
    expect(question.contentType).toBe('pastPaper');
    expect(question.isSolution).toBe(false);

    expect(solution.isSolution).toBe(true);
    expect(solution.subject).toBe('Physics');
    expect(solution.year).toBe(2025);
    expect(solution.pairingKey).toBe(question.pairingKey);
  });

  it('detects textbooks and French corrigé solution files', () => {
    const book = parseFilenameMetadata('Electrotechnics_Handbook_2024.pdf');
    expect(book.contentType).toBe('book');
    expect(book.subject).toBe('Electrotechnics');
    expect(book.year).toBe(2024);
    expect(book.isSolution).toBe(false);

    const corrige = parseFilenameMetadata(
      'Baccalaureat_Mathematics_2024_P1_Corrige.pdf',
    );
    expect(corrige.examBoard).toBe('Baccalauréat');
    expect(corrige.isSolution).toBe(true);
    expect(corrige.contentType).toBe('pastPaper');
  });
});
