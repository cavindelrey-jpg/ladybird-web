import { useAuth } from '../../context/AuthContext';
import { useContinueLearning, useMyCourses, useRecentResources } from '../../hooks/useDashboard';
import { courseDetailPath } from '../../api/courses';
import { CourseCard } from '../../components/cards/CourseCard';
import { ResourceCard } from '../../components/cards/ResourceCard';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { EmptyState } from '../../components/feedback/EmptyState';

export function DashboardPage() {
  const { appUser } = useAuth();
  const continueLearning = useContinueLearning();
  const myCourses = useMyCourses();
  const recentResources = useRecentResources();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-display text-[23px] font-extrabold text-txt">
        Welcome back{appUser?.name ? `, ${appUser.name.split(' ')[0]}` : ''}
      </h1>

      <Section title="Continue Learning">
        {continueLearning.loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <LoadingSkeleton className="h-56 w-full" count={2} />
          </div>
        )}
        {continueLearning.data && continueLearning.data.length === 0 && (
          <EmptyState title="Nothing in progress yet" description="Courses you open will show up here." />
        )}
        {continueLearning.data && continueLearning.data.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {continueLearning.data.map((course) => (
              <CourseCard key={course.id} course={course} to={courseDetailPath(course)} />
            ))}
          </div>
        )}
      </Section>

      <Section title="My Courses">
        {myCourses.loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <LoadingSkeleton className="h-56 w-full" count={2} />
          </div>
        )}
        {myCourses.data && myCourses.data.length === 0 && (
          <EmptyState title="You haven't enrolled in any courses yet" />
        )}
        {myCourses.data && myCourses.data.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myCourses.data.map((course) => (
              <CourseCard key={course.id} course={course} to={courseDetailPath(course)} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Recent Resources">
        {recentResources.loading && <LoadingSkeleton className="h-16 w-full" count={3} />}
        {recentResources.data && recentResources.data.length === 0 && (
          <EmptyState title="No resources viewed yet" description="Library items you open will show up here." />
        )}
        {recentResources.data && recentResources.data.length > 0 && (
          <div className="flex flex-col gap-2">
            {recentResources.data.map((item) => (
              <ResourceCard key={item.id} content={item} to={`/library/content/${item.id}`} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Upcoming Academic Work">
        <EmptyState
          title="Not available yet"
          description="Assignment/test due dates aren't tracked in Academia yet, so nothing is shown here rather than guessing."
        />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-[18px] font-bold text-txt">{title}</h2>
      {children}
    </section>
  );
}
