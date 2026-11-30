interface DeltaOp {
  insert?: string;
  attributes?: { bold?: boolean; italic?: boolean; header?: number; link?: string };
}

interface Delta {
  ops?: DeltaOp[];
}

/**
 * Minimal Quill Delta -> React renderer covering plain text, bold,
 * italic, links, and header/paragraph breaks — the subset actually
 * used by lesson bodies authored in the Flutter app's flutter_quill
 * editor. Swap for the `quill-delta-to-html` package if richer
 * formatting (lists, blockquotes, images) shows up in real content.
 */
export function LessonTextBody({ delta }: { delta: unknown }) {
  const ops = isDelta(delta) ? delta.ops ?? [] : null;

  if (!ops || ops.length === 0) {
    return <p className="font-body text-[15px] text-muted">This lesson has no written content.</p>;
  }

  const paragraphs: React.ReactNode[][] = [[]];

  ops.forEach((op, i) => {
    if (typeof op.insert !== 'string') return;
    const lines = op.insert.split('\n');
    lines.forEach((line, lineIndex) => {
      if (line) {
        let node: React.ReactNode = line;
        if (op.attributes?.bold) node = <strong key={i + '-' + lineIndex}>{node}</strong>;
        if (op.attributes?.italic) node = <em key={i + '-' + lineIndex + 'i'}>{node}</em>;
        if (op.attributes?.link) {
          node = (
            <a
              key={i + '-' + lineIndex + 'a'}
              href={op.attributes.link}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              {node}
            </a>
          );
        }
        paragraphs[paragraphs.length - 1].push(node);
      }
      if (lineIndex < lines.length - 1) {
        paragraphs.push([]);
      }
    });
  });

  return (
    <div className="flex flex-col gap-4 font-body text-[15px] leading-[1.65] text-txt">
      {paragraphs
        .filter((p) => p.length > 0)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </div>
  );
}

function isDelta(value: unknown): value is Delta {
  return typeof value === 'object' && value !== null && 'ops' in value;
}
