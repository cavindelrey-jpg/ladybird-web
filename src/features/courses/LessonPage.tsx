import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useLesson } from '../../hooks/useLessons';
import { incrementLessonView } from '../../api/engagement';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LessonVideoPlayer } from '../../components/lesson/LessonVideoPlayer';
import { LessonTextBody } from '../../components/lesson/LessonTextBody';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';

export function LessonPage() {
  const { level = '', subject = '', topic = '', courseId = '', lessonId = '' } = useParams();
  const { data: lesson, loading, error, reload } = useLesson(lessonId);
  const viewedRef = useRef<string | null>(null);

  useEffect(() => {
    if (lesson && viewedRef.current !== lesson.id) {
      viewedRef.current = lesson.id;
      incrementLessonView(lesson.id);
    }
  }, [lesson]);

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!lesson) return null;

  const coursePath = `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}/${courseId}`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Courses', to: '/courses' },
          { label: level, to: `/courses/${encodeURIComponent(level)}` },
          { label: subject, to: `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}` },
          { label: topic, to: `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}` },
          { label: 'Course', to: coursePath },
          { label: lesson.title },
        ]}
      />

      <h1 className="font-display text-[23px] font-extrabold text-txt">{lesson.title}</h1>

      {lesson.video_url && <LessonVideoPlayer url={lesson.video_url} />}
      <LessonTextBody delta={lesson.body_delta} />
    </div>
  );
}
