import { describe, expect, it } from 'vitest';
import {
  deltaToEditableMarkdown,
  estimateReadingTimeMinutes,
  markdownToQuillDelta,
  parseArticleContent,
} from './articleContent';

describe('articleContent editorial parser & serializer', () => {
  it('parses rich Quill Delta JSON with headings, inline formatting, blockquotes, lists, and images', () => {
    const delta = [
      { insert: 'Exam Preparation Guide' },
      { insert: '\n', attributes: { header: 1 } },
      { insert: 'Always practice with ' },
      { insert: 'timed papers', attributes: { bold: true } },
      { insert: ' and ' },
      { insert: 'review mistakes', attributes: { italic: true } },
      { insert: '.\n' },
      { insert: 'Consistency beats cramming every single time.' },
      { insert: '\n', attributes: { blockquote: true } },
      { insert: 'Create a weekly timetable' },
      { insert: '\n', attributes: { list: 'bullet' } },
      { insert: 'Solve past questions under exam conditions' },
      { insert: '\n', attributes: { list: 'bullet' } },
      { insert: { image: 'https://example.com/lab-setup.jpg' }, attributes: { alt: 'Physics lab setup' } },
      { insert: '\n' },
    ];

    const blocks = parseArticleContent(delta);

    expect(blocks).toHaveLength(5);
    expect(blocks[0]).toEqual({
      type: 'heading',
      level: 1,
      runs: [{ text: 'Exam Preparation Guide' }],
    });
    expect(blocks[1]).toEqual({
      type: 'paragraph',
      runs: [
        { text: 'Always practice with ' },
        { text: 'timed papers', bold: true },
        { text: ' and ' },
        { text: 'review mistakes', italic: true },
        { text: '.' },
      ],
    });
    expect(blocks[2]).toEqual({
      type: 'blockquote',
      runs: [{ text: 'Consistency beats cramming every single time.' }],
    });
    expect(blocks[3]).toEqual({
      type: 'list',
      ordered: false,
      items: [
        [{ text: 'Create a weekly timetable' }],
        [{ text: 'Solve past questions under exam conditions' }],
      ],
    });
    expect(blocks[4]).toEqual({
      type: 'image',
      url: 'https://example.com/lab-setup.jpg',
      caption: 'Physics lab setup',
    });
  });

  it('round-trips markdown -> Quill Delta -> editable markdown cleanly', () => {
    const md = [
      '## Key Concepts',
      '',
      'Learn **kinematics** and *electromagnetism* carefully.',
      '',
      '> Understanding the fundamentals saves hours during exams.',
      '',
      '- Read the syllabus',
      '- Practice diagrams',
      '',
      '![Circuit diagram](https://example.com/circuit.png)',
    ].join('\n');

    const delta = markdownToQuillDelta(md);
    const parsed = parseArticleContent(delta);

    expect(parsed.some((b) => b.type === 'heading' && b.level === 2)).toBe(true);
    expect(parsed.some((b) => b.type === 'blockquote')).toBe(true);
    expect(parsed.some((b) => b.type === 'list' && !b.ordered)).toBe(true);
    expect(parsed.some((b) => b.type === 'image' && b.url === 'https://example.com/circuit.png')).toBe(true);

    const editable = deltaToEditableMarkdown(delta);
    expect(editable).toContain('## Key Concepts');
    expect(editable).toContain('**kinematics**');
    expect(editable).toContain('> Understanding the fundamentals');
    expect(editable).toContain('![Circuit diagram](https://example.com/circuit.png)');
  });

  it('estimates reading time with minimum of 1 minute', () => {
    expect(estimateReadingTimeMinutes('Short note')).toBe(1);
    const longText = Array.from({ length: 500 }, () => 'word').join(' ');
    expect(estimateReadingTimeMinutes(longText)).toBe(3);
  });
});
