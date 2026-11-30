import type { QuizQuestion } from '../../api/tests';

interface QuestionCardProps {
  question: QuizQuestion;
  index: number;
  total: number;
  value: string | number | undefined;
  onChange: (value: string | number) => void;
}

export function QuestionCard({ question, index, total, value, onChange }: QuestionCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surf p-6 shadow-sm">
      <span className="font-body text-[11.5px] font-bold uppercase tracking-wide text-muted">
        Question {index + 1} of {total}
      </span>
      <p className="font-display text-[18px] font-bold text-txt">{question.prompt}</p>

      {question.type === 'mcq' && question.options ? (
        <div className="flex flex-col gap-2">
          {question.options.map((option, i) => (
            <label
              key={i}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${
                value === i ? 'border-primary bg-primary-bg' : 'border-border hover:bg-surf-3'
              }`}
            >
              <input
                type="radio"
                name={question.id}
                checked={value === i}
                onChange={() => onChange(i)}
                className="accent-[var(--color-primary)]"
              />
              <span className="font-body text-[14px] text-txt">{option}</span>
            </label>
          ))}
        </div>
      ) : (
        <textarea
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          rows={question.type === 'longForm' ? 8 : 4}
          placeholder="Your answer…"
          className="rounded-xl border border-border bg-surf-3 p-3.5 font-body text-[14px] text-txt outline-none focus:border-primary"
        />
      )}
    </div>
  );
}
