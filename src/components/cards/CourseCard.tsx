import { Link } from 'react-router-dom';
import type { Course } from '../../api/courses';

export function CourseCard({ course, to }: { course: Course; to: string }) {
  return (
    <Link
      to={to}
      className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surf shadow-sm transition-shadow hover:shadow-md
        outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      <div className="h-32 w-full bg-surf-3">
        {course.cover_image_url && (
          <img src={course.cover_image_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <p className="font-display text-[15px] font-bold text-txt">{course.title}</p>
        {course.description && (
          <p className="line-clamp-2 font-body text-[13px] text-txt-2">{course.description}</p>
        )}
        <div className="flex items-center gap-3 font-body text-[11.5px] font-medium text-muted">
          <span>{course.enrolled_count} enrolled</span>
          {course.avg_rating != null && <span>★ {course.avg_rating.toFixed(1)}</span>}
        </div>
      </div>
    </Link>
  );
}
