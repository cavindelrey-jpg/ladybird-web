import { Link } from 'react-router-dom';

export function QuizResult({ backTo }: { backTo: string }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-green-bg bg-green-bg/40 px-6 py-14 text-center">
      <span className="text-4xl" aria-hidden="true">
        ✅
      </span>
      <p className="font-display text-[18px] font-bold text-txt">Quiz submitted</p>
      <p className="max-w-sm font-body text-[13px] text-txt-2">
        Your answers have been recorded. Multiple-choice questions are graded automatically;
        written answers are graded by your instructor.
      </p>
      <Link
        to={backTo}
        className="inline-flex items-center justify-center rounded-xl border-[1.5px] border-primary px-5 py-3 font-display text-[15px] font-bold text-primary hover:bg-primary-bg"
      >
        Back to course
      </Link>
    </div>
  );
}
