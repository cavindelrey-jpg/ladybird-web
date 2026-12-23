import { supabase } from '../lib/supabase';
import { BRAND } from '../config/brand';
import type { AcademicContent } from '../types/models';

export interface CourseRecord {
  id: string;
  level: string;
  category: string;
  topic: string;
  title: string;
  description: string;
  difficulty: string;
  cover_image_url: string | null;
  published: boolean;
  creator_id: string | null;
  creator_name: string;
  enrolled_count: number;
  like_count: number;
  institution_id: string | null;
}

export interface CourseLessonRecord {
  id: string;
  course_id: string;
  title: string;
  video_url: string | null;
  body_delta: unknown;
  duration_seconds: number | null;
  sort_order: number;
  cover_image_url: string | null;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TestRecord {
  id: string;
  subject: string;
  category: string;
  topic: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questions: QuizQuestion[];
  created_by: string | null;
  created_by_name: string;
  institution_id: string | null;
  published: boolean;
}

export interface TestAttemptRecord {
  id: string;
  test_id: string;
  user_id: string;
  total_possible_points: number;
  status: string;
  total_xp_awarded: number;
  submitted_at: string;
}

/**
 * Extracts readable text from Quill Delta JSON (`{ ops: [...] }` or `[...]`) or plain string.
 */
export function extractDeltaText(delta: unknown): string {
  if (!delta) return '';
  if (typeof delta === 'string') {
    const trimmed = delta.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return extractDeltaText(JSON.parse(trimmed));
      } catch {
        return delta;
      }
    }
    return delta;
  }
  if (Array.isArray(delta)) {
    return delta
      .map((op) => {
        if (typeof op === 'string') return op;
        if (op && typeof op === 'object' && 'insert' in op) {
          const ins = (op as { insert?: unknown }).insert;
          return typeof ins === 'string' ? ins : '\n';
        }
        return '';
      })
      .join('');
  }
  if (typeof delta === 'object' && 'ops' in delta) {
    return extractDeltaText((delta as { ops?: unknown }).ops);
  }
  return '';
}

function normalizeQuestion(raw: unknown, idx: number): QuizQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  const prompt = String(q.question ?? q.prompt ?? q.text ?? q.title ?? '').trim();
  if (!prompt) return null;

  const rawOpts = Array.isArray(q.options)
    ? q.options
    : Array.isArray(q.choices)
      ? q.choices
      : [];
  const options = rawOpts.map((o) =>
    typeof o === 'string' ? o : String((o as { text?: unknown })?.text ?? o ?? ''),
  );
  if (options.length === 0) return null;

  let correctIndex = 0;
  if (typeof q.correctIndex === 'number') correctIndex = q.correctIndex;
  else if (typeof q.correct_index === 'number') correctIndex = q.correct_index;
  else if (typeof q.correctOptionIndex === 'number') correctIndex = q.correctOptionIndex;
  else if (typeof q.answerIndex === 'number') correctIndex = q.answerIndex;
  else if (typeof q.correctAnswer === 'string') {
    const found = options.findIndex(
      (opt) => opt.trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase(),
    );
    if (found >= 0) correctIndex = found;
  } else if (typeof q.answer === 'string') {
    const letter = String(q.answer).trim().toUpperCase();
    const letterIdx = ['A', 'B', 'C', 'D', 'E'].indexOf(letter);
    if (letterIdx >= 0 && letterIdx < options.length) {
      correctIndex = letterIdx;
    } else {
      const found = options.findIndex(
        (opt) => opt.trim().toLowerCase() === String(q.answer).trim().toLowerCase(),
      );
      if (found >= 0) correctIndex = found;
    }
  }

  return {
    id: String(q.id ?? `q${idx + 1}`),
    prompt,
    options,
    correctIndex: Math.max(0, Math.min(options.length - 1, correctIndex)),
    explanation: String(q.explanation ?? q.rationale ?? ''),
  };
}

export async function fetchCourses(): Promise<{
  levels: string[];
  courses: CourseRecord[];
  error: string | null;
}> {
  const [levelsRes, coursesRes] = await Promise.all([
    supabase.from('course_levels').select('name, sort_order').order('sort_order', { ascending: true }),
    supabase
      .from('courses')
      .select(
        'id, level, category, topic, title, description, difficulty, cover_image_url, published, creator_id, creator_name, enrolled_count, like_count, institution_id',
      )
      .eq('published', true)
      .order('sort_order', { ascending: true })
      .limit(200),
  ]);

  if (coursesRes.error) {
    return { levels: [], courses: [], error: coursesRes.error.message };
  }

  const courses: CourseRecord[] = (coursesRes.data ?? []).map((r) => ({
    id: String(r.id),
    level: String(r.level ?? 'General'),
    category: String(r.category ?? 'General'),
    topic: String(r.topic ?? ''),
    title: String(r.title ?? 'Untitled Course'),
    description: String(r.description ?? ''),
    difficulty: String(r.difficulty ?? 'Intermediate'),
    cover_image_url: r.cover_image_url ? String(r.cover_image_url) : null,
    published: Boolean(r.published),
    creator_id: r.creator_id ? String(r.creator_id) : null,
    creator_name: String(r.creator_name ?? `${BRAND.appName} Faculty`),
    enrolled_count: Number(r.enrolled_count ?? 0),
    like_count: Number(r.like_count ?? 0),
    institution_id: r.institution_id ? String(r.institution_id) : null,
  }));

  const dbLevels = (levelsRes.data ?? []).map((l) => String(l.name));
  const derivedLevels = Array.from(new Set(courses.map((c) => c.level).filter(Boolean)));
  const levels = dbLevels.length > 0 ? dbLevels : derivedLevels;

  return { levels, courses, error: null };
}

export async function fetchCourseById(courseId: string): Promise<{
  data: CourseRecord | null;
  error: string | null;
}> {
  const { data: r, error } = await supabase
    .from('courses')
    .select(
      'id, level, category, topic, title, description, difficulty, cover_image_url, published, creator_id, creator_name, enrolled_count, like_count, institution_id',
    )
    .eq('id', courseId)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  if (!r) return { data: null, error: 'Course not found.' };

  return {
    data: {
      id: String(r.id),
      level: String(r.level ?? 'General'),
      category: String(r.category ?? 'General'),
      topic: String(r.topic ?? ''),
      title: String(r.title ?? 'Untitled Course'),
      description: String(r.description ?? ''),
      difficulty: String(r.difficulty ?? 'Intermediate'),
      cover_image_url: r.cover_image_url ? String(r.cover_image_url) : null,
      published: Boolean(r.published),
      creator_id: r.creator_id ? String(r.creator_id) : null,
      creator_name: String(r.creator_name ?? `${BRAND.appName} Faculty`),
      enrolled_count: Number(r.enrolled_count ?? 0),
      like_count: Number(r.like_count ?? 0),
      institution_id: r.institution_id ? String(r.institution_id) : null,
    },
    error: null,
  };
}

export async function fetchCourseLessons(courseId: string): Promise<{
  data: CourseLessonRecord[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('course_lessons')
    .select('id, course_id, title, video_url, body_delta, duration_seconds, sort_order, cover_image_url')
    .eq('course_id', courseId)
    .order('sort_order', { ascending: true });

  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((l, idx) => ({
      id: String(l.id),
      course_id: String(l.course_id),
      title: String(l.title ?? `Lesson ${idx + 1}`),
      video_url: l.video_url ? String(l.video_url) : null,
      body_delta: l.body_delta,
      duration_seconds: l.duration_seconds != null ? Number(l.duration_seconds) : null,
      sort_order: Number(l.sort_order ?? idx),
      cover_image_url: l.cover_image_url ? String(l.cover_image_url) : null,
    })),
    error: null,
  };
}

export async function fetchRecentCourseIds(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('course_recent_views')
    .select('course_id')
    .eq('user_id', userId)
    .order('viewed_at', { ascending: false })
    .limit(6);
  return (data ?? []).map((r) => String(r.course_id));
}

export async function recordCourseView(courseId: string, userId?: string | null): Promise<void> {
  if (!userId) return;
  try {
    await supabase.from('course_recent_views').upsert(
      { course_id: courseId, user_id: userId, viewed_at: new Date().toISOString() },
      { onConflict: 'course_id,user_id' },
    );
    await supabase.rpc('mark_course_enrolled', { p_course_id: courseId });
  } catch {
    // best effort
  }
}

export async function createCourseWithLesson(input: {
  title: string;
  level: string;
  category: string;
  topic: string;
  description: string;
  firstLessonTitle: string;
  firstLessonBody: string;
  creatorId: string;
  creatorName: string;
  institutionId: string | null;
}): Promise<{ data: CourseRecord | null; error: string | null }> {
  const { data: courseRow, error } = await supabase
    .from('courses')
    .insert({
      title: input.title.trim(),
      level: input.level.trim() || 'Vocational',
      category: input.category.trim() || 'General',
      topic: input.topic.trim() || input.title.trim(),
      description: input.description.trim(),
      published: true,
      creator_id: input.creatorId,
      creator_name: input.creatorName,
      institution_id: input.institutionId,
    })
    .select('*')
    .single();

  if (error || !courseRow) {
    return { data: null, error: error?.message ?? 'Failed to create course.' };
  }

  if (input.firstLessonTitle.trim() || input.firstLessonBody.trim()) {
    await supabase.from('course_lessons').insert({
      course_id: courseRow.id,
      title: input.firstLessonTitle.trim() || 'Lesson 1: Overview',
      body_delta: [{ insert: `${input.firstLessonBody.trim()}\n` }],
      sort_order: 1,
    });
  }

  return {
    data: {
      id: String(courseRow.id),
      level: String(courseRow.level ?? 'General'),
      category: String(courseRow.category ?? 'General'),
      topic: String(courseRow.topic ?? ''),
      title: String(courseRow.title ?? ''),
      description: String(courseRow.description ?? ''),
      difficulty: String(courseRow.difficulty ?? 'Intermediate'),
      cover_image_url: courseRow.cover_image_url ? String(courseRow.cover_image_url) : null,
      published: true,
      creator_id: courseRow.creator_id ? String(courseRow.creator_id) : null,
      creator_name: String(courseRow.creator_name ?? input.creatorName),
      enrolled_count: 0,
      like_count: 0,
      institution_id: courseRow.institution_id ? String(courseRow.institution_id) : null,
    },
    error: null,
  };
}

export async function fetchTests(): Promise<{
  data: TestRecord[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('tests')
    .select(
      'id, subject, category, topic, title, description, difficulty, questions, created_by, created_by_name, institution_id, published',
    )
    .eq('published', true)
    .order('title', { ascending: true })
    .limit(400);

  if (error) return { data: [], error: error.message };

  const mapped: TestRecord[] = (data ?? []).map((r) => {
    const rawQs = Array.isArray(r.questions) ? r.questions : [];
    const questions = rawQs
      .map((q, idx) => normalizeQuestion(q, idx))
      .filter((x): x is QuizQuestion => Boolean(x));

    return {
      id: String(r.id),
      subject: String(r.subject ?? 'General'),
      category: String(r.category ?? r.subject ?? 'General'),
      topic: String(r.topic ?? ''),
      title: String(r.title ?? 'Practice Quiz'),
      description: String(r.description ?? ''),
      difficulty: (r.difficulty === 'easy' || r.difficulty === 'hard'
        ? r.difficulty
        : 'medium') as TestRecord['difficulty'],
      questions,
      created_by: r.created_by ? String(r.created_by) : null,
      created_by_name: String(r.created_by_name ?? BRAND.appName),
      institution_id: r.institution_id ? String(r.institution_id) : null,
      published: Boolean(r.published),
    };
  });

  return { data: mapped, error: null };
}

export async function fetchMyTestAttempts(userId: string): Promise<TestAttemptRecord[]> {
  const { data } = await supabase
    .from('test_attempts')
    .select('id, test_id, user_id, total_possible_points, status, total_xp_awarded, submitted_at')
    .eq('user_id', userId)
    .order('submitted_at', { ascending: false })
    .limit(100);

  return (data ?? []).map((a) => ({
    id: String(a.id),
    test_id: String(a.test_id),
    user_id: String(a.user_id),
    total_possible_points: Number(a.total_possible_points ?? 0),
    status: String(a.status ?? 'graded'),
    total_xp_awarded: Number(a.total_xp_awarded ?? 0),
    submitted_at: String(a.submitted_at ?? ''),
  }));
}

export async function submitTestAttempt(input: {
  testId: string;
  userId: string;
  responses: Record<string, number>;
  correctCount: number;
  totalQuestions: number;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.from('test_attempts').insert({
    test_id: input.testId,
    user_id: input.userId,
    responses: input.responses,
    total_possible_points: input.totalQuestions,
    status: 'graded',
    total_xp_awarded: input.correctCount * 10,
    submitted_at: new Date().toISOString(),
    graded_at: new Date().toISOString(),
  });
  return { error: error ? error.message : null };
}

export async function createTestQuiz(input: {
  title: string;
  subject: string;
  category: string;
  topic: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questions: QuizQuestion[];
  createdBy: string;
  createdByName: string;
  institutionId: string | null;
}): Promise<{ data: TestRecord | null; error: string | null }> {
  const { data, error } = await supabase
    .from('tests')
    .insert({
      title: input.title.trim(),
      subject: input.subject.trim() || 'General',
      category: input.category.trim() || 'Vocational',
      topic: input.topic.trim() || input.subject.trim(),
      description: input.description.trim(),
      difficulty: input.difficulty,
      questions: input.questions.map((q) => ({
        id: q.id,
        question: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      })),
      created_by: input.createdBy,
      created_by_name: input.createdByName,
      institution_id: input.institutionId,
      published: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: error?.message ?? 'Failed to create quiz.' };
  }

  return {
    data: {
      id: String(data.id),
      subject: String(data.subject ?? ''),
      category: String(data.category ?? ''),
      topic: String(data.topic ?? ''),
      title: String(data.title ?? ''),
      description: String(data.description ?? ''),
      difficulty: input.difficulty,
      questions: input.questions,
      created_by: input.createdBy,
      created_by_name: input.createdByName,
      institution_id: input.institutionId,
      published: true,
    },
    error: null,
  };
}

export async function fetchHomeSummary(params: {
  userId?: string | null;
  schoolId: string;
}): Promise<{
  recentMaterials: AcademicContent[];
  quizzesCompleted: number;
  todaySlots: Array<{ id: string; time: string; title: string; subtitle: string }>;
  recentHomework: Array<{ id: string; title: string; subject: string; due_at: string }>;
  recentAnnouncements: Array<{ id: string; title: string; body: string; author_name: string; created_at: string }>;
  recentClubs: Array<{ id: string; name: string; category: string; member_count: number }>;
}> {
  const jsDay = new Date().getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun

  const [contentRes, attemptsRes, studyRes, schoolTtRes, hwRes, annRes, clubsRes] =
    await Promise.all([
      supabase
        .from('academic_content')
        .select('*')
        .order('upload_date', { ascending: false })
        .limit(8),
      params.userId
        ? supabase
            .from('test_attempts')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', params.userId)
        : Promise.resolve({ count: 0 }),
      params.userId
        ? supabase
            .from('personal_study_slots')
            .select('id, start_time, end_time, activity, subject')
            .eq('user_id', params.userId)
            .eq('day_of_week', isoDay)
            .order('start_time', { ascending: true })
            .limit(4)
        : Promise.resolve({ data: [] }),
      params.schoolId
        ? supabase
            .from('school_timetable_slots')
            .select('id, start_time, end_time, subject, room, class_level')
            .eq('school_id', params.schoolId)
            .eq('day_of_week', isoDay)
            .order('start_time', { ascending: true })
            .limit(4)
        : Promise.resolve({ data: [] }),
      params.schoolId
        ? supabase
            .from('homework')
            .select('id, title, subject, due_at')
            .eq('school_id', params.schoolId)
            .order('due_at', { ascending: true })
            .limit(4)
        : Promise.resolve({ data: [] }),
      supabase
        .from('announcements')
        .select('id, title, body, author_name, created_at')
        .order('created_at', { ascending: false })
        .limit(4),
      supabase
        .from('clubs')
        .select('id, name, category, member_count')
        .order('member_count', { ascending: false })
        .limit(4),
    ]);

  const recentMaterials: AcademicContent[] = (contentRes.data ?? [])
    .filter((r) => !Array.isArray(r.tags) || !r.tags.includes('__trashed__'))
    .slice(0, 4)
    .map((r) => ({
      id: String(r.id),
      title: String(r.title ?? 'Untitled'),
      description: String(r.description ?? ''),
      thumbnail_url: r.thumbnail_url ? String(r.thumbnail_url) : null,
      file_url: r.file_url ? String(r.file_url) : null,
      content_type: (r.content_type || 'note') as AcademicContent['content_type'],
      subject: String(r.subject ?? ''),
      level: String(r.level ?? ''),
      exam_board: String(r.exam_board ?? ''),
      year: r.year != null ? Number(r.year) : null,
      folder_id: r.folder_id ? String(r.folder_id) : null,
      institution_id: r.institution_id ? String(r.institution_id) : null,
      uploaded_by: r.uploaded_by ? String(r.uploaded_by) : null,
      uploader_name: String(r.uploader_name ?? 'Staff'),
      file_size_bytes: r.file_size_bytes != null ? Number(r.file_size_bytes) : null,
      upload_date: String(r.upload_date ?? ''),
      tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
      views: Number(r.views ?? 0),
      downloads: Number(r.downloads ?? 0),
      solution_file_url: r.solution_file_url ? String(r.solution_file_url) : null,
      solution_title: r.solution_title ? String(r.solution_title) : null,
      solution_file_size_bytes:
        r.solution_file_size_bytes != null ? Number(r.solution_file_size_bytes) : null,
    }));

  const todaySlots: Array<{ id: string; time: string; title: string; subtitle: string }> = [
    ...((schoolTtRes.data ?? []) as Array<Record<string, unknown>>).map((s) => ({
      id: `tt-${s.id}`,
      time: `${s.start_time} – ${s.end_time}`,
      title: String(s.subject ?? ''),
      subtitle: [s.class_level, s.room].filter(Boolean).join(' • ') || 'School Timetable',
    })),
    ...((studyRes.data ?? []) as Array<Record<string, unknown>>).map((s) => ({
      id: `ps-${s.id}`,
      time: `${s.start_time} – ${s.end_time}`,
      title: String(s.activity ?? s.subject ?? 'Study Block'),
      subtitle: String(s.subject || 'Personal Study Plan'),
    })),
  ].slice(0, 4);

  return {
    recentMaterials,
    quizzesCompleted: Number(attemptsRes.count ?? 0),
    todaySlots,
    recentHomework: ((hwRes.data ?? []) as Array<Record<string, unknown>>).map((h) => ({
      id: String(h.id),
      title: String(h.title ?? ''),
      subject: String(h.subject ?? ''),
      due_at: String(h.due_at ?? ''),
    })),
    recentAnnouncements: ((annRes.data ?? []) as Array<Record<string, unknown>>).map((a) => ({
      id: String(a.id),
      title: String(a.title ?? ''),
      body: String(a.body ?? ''),
      author_name: String(a.author_name ?? BRAND.appName),
      created_at: String(a.created_at ?? ''),
    })),
    recentClubs: ((clubsRes.data ?? []) as Array<Record<string, unknown>>).map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ''),
      category: String(c.category ?? 'Academic'),
      member_count: Number(c.member_count ?? 0),
    })),
  };
}
