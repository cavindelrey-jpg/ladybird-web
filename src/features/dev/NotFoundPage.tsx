import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-4 text-center">
      <span className="text-5xl" aria-hidden="true">
        🧭
      </span>
      <h1 className="font-display text-[23px] font-extrabold text-txt">Page not found</h1>
      <p className="font-body text-[14px] text-txt-2">
        The page you're looking for doesn't exist or may have moved.
      </p>
      <Link
        to="/"
        className="rounded-xl bg-primary px-5 py-3 font-display text-[15px] font-bold text-white"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
