import { useState } from 'react';
import type { QuizQuestion, QuizResponses } from '../../api/tests';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { QuestionCard } from './QuestionCard';
import { Button } from '../forms/Button';

interface QuizRunnerProps {
  questions: QuizQuestion[];
  onSubmit: (responses: QuizResponses) => void;
  submitting: boolean;
}

export function QuizRunner({ questions, onSubmit, submitting }: QuizRunnerProps) {
  const isDesktop = useIsDesktop();
  const [responses, setResponses] = useState<QuizResponses>({});
  const [index, setIndex] = useState(0);

  function setAnswer(questionId: string, value: string | number) {
    setResponses((prev) => ({ ...prev, [questionId]: value }));
  }

  if (isDesktop) {
    return (
      <div className="flex gap-8">
        <div className="flex flex-1 flex-col gap-5">
          {questions.map((q, i) => (
            <QuestionCard
              key={q.id}
              question={q}
              index={i}
              total={questions.length}
              value={responses[q.id]}
              onChange={(value) => setAnswer(q.id, value)}
            />
          ))}
          <Button onClick={() => onSubmit(responses)} disabled={submitting} className="self-start">
            {submitting ? 'Submitting…' : 'Submit quiz'}
          </Button>
        </div>
        <nav className="sticky top-6 flex h-fit w-40 shrink-0 flex-col gap-1.5">
          {questions.map((q, i) => (
            <a
              key={q.id}
              href={`#question-${i}`}
              className={`rounded-lg px-3 py-2 font-body text-[12px] font-semibold ${
                responses[q.id] !== undefined ? 'bg-primary-bg text-primary' : 'bg-surf-3 text-muted'
              }`}
            >
              Question {i + 1}
            </a>
          ))}
        </nav>
      </div>
    );
  }

  const question = questions[index];
  const isLast = index === questions.length - 1;

  return (
    <div className="flex flex-col gap-5">
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-surf-3"
        role="progressbar"
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={questions.length}
        aria-label={`Question ${index + 1} of ${questions.length}`}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-[280ms]"
          style={{ width: `${((index + 1) / questions.length) * 100}%` }}
        />
      </div>

      <QuestionCard
        question={question}
        index={index}
        total={questions.length}
        value={responses[question.id]}
        onChange={(value) => setAnswer(question.id, value)}
      />

      <div className="flex gap-3">
        {index > 0 && (
          <Button variant="outline" onClick={() => setIndex((i) => i - 1)} className="flex-1">
            Back
          </Button>
        )}
        {isLast ? (
          <Button onClick={() => onSubmit(responses)} disabled={submitting} className="flex-1">
            {submitting ? 'Submitting…' : 'Submit quiz'}
          </Button>
        ) : (
          <Button onClick={() => setIndex((i) => i + 1)} className="flex-1">
            Next
          </Button>
        )}
      </div>
    </div>
  );
}
