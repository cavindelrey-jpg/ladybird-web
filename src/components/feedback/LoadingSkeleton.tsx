interface LoadingSkeletonProps {
  className?: string;
  count?: number;
}

export function LoadingSkeleton({
  className = "h-24 w-full",
  count = 1,
}: LoadingSkeletonProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`rounded-[12px] bg-surf-2 ${className}`}
          aria-hidden="true"
        />
      ))}
    </>
  );
}
