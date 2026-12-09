import { Button } from "../forms/Button";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-bg bg-red-bg/40 px-6 py-14 text-center">
      <p className="font-display text-[15px] font-bold text-red">
        Something went wrong
      </p>
      <p className="max-w-sm font-body text-[13px] text-txt-2">{message}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
