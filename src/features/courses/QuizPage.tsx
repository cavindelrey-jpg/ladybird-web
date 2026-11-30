import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTest } from '../../hooks/useTest';
import { submitAttempt, type QuizResponses } from '../../api/tests';
import { isSuccess } from '../../lib/result';
import { humanizeError } from '../../lib/errors';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { QuizRunner } from '../../components/quiz/QuizRunner';
import { QuizResult } from '../../components/quiz/QuizResult';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';

export function QuizPage() {
  const { testId = '' } = useParams();
  const { data, loading, error, reload } = useTest(testId);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(responses: QuizResponses) {
    setSubmitting(true);
    setSubmitError(null);
    const result = await submitAttempt(testId, responses);
    setSubmitting(false);
    if (isSuccess(result)) {
      setSubmitted(true);
    } else {
      setSubmitError(humanizeError(result.cause ?? result.message));
    }
  }

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Courses', to: '/courses' }, { label: data.test.title }]} />
      <h1 className="font-display text-[23px] font-extrabold text-txt">{data.test.title}</h1>
      {data.test.description && (
        <p className="font-body text-[15px] text-txt-2">{data.test.description}</p>
      )}

      {submitted ? (
        <QuizResult backTo="/courses" />
      ) : (
        <>
          {submitError && <p className="font-body text-[13px] text-red">{submitError}</p>}
          <QuizRunner questions={data.questions} onSubmit={handleSubmit} submitting={submitting} />
        </>
      )}
    </div>
  );
}
