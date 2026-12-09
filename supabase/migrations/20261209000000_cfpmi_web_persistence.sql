-- 20261209000000_cfpmi_web_persistence.sql
-- Idempotent migration ensuring school_students, school_classes, and school_marks
-- support full persistent manual & bulk CRUD in CFPMI Web.
-- Paste into Supabase Dashboard -> SQL Editor -> Run (safe to re-run).

-- 1. school_classes
create table if not exists public.school_classes (
  id text primary key,
  school_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  code text,
  programme text,
  academic_year text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_classes_school_name_unique unique (school_id, name)
);

alter table public.school_classes enable row level security;

drop policy if exists "school members can read classes" on public.school_classes;
create policy "school members can read classes" on public.school_classes
  for select using (
    public.has_school_role(school_id, 'student')
    or exists (select 1 from public.users where id = auth.uid() and role = 'super_admin')
  );

drop policy if exists "school staff can write classes" on public.school_classes;
create policy "school staff can write classes" on public.school_classes
  for all using (
    public.has_school_role(school_id, 'lecturer')
    or exists (select 1 from public.users where id = auth.uid() and role = 'super_admin')
  ) with check (
    public.has_school_role(school_id, 'lecturer')
    or exists (select 1 from public.users where id = auth.uid() and role = 'super_admin')
  );

-- 2. school_students
create table if not exists public.school_students (
  id text primary key,
  school_id uuid not null references public.institutions(id) on delete cascade,
  student_name text not null,
  class_level text not null,
  matricule text,
  email text,
  parent_contact text,
  gender text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists school_students_school_class_idx
  on public.school_students (school_id, class_level);

alter table public.school_students enable row level security;

drop policy if exists "school staff manage students" on public.school_students;
create policy "school staff manage students" on public.school_students
  for all using (
    public.has_school_role(school_id, 'lecturer')
    or exists (select 1 from public.users where id = auth.uid() and role = 'super_admin')
  ) with check (
    public.has_school_role(school_id, 'lecturer')
    or exists (select 1 from public.users where id = auth.uid() and role = 'super_admin')
  );

-- 3. Allow school_marks to reference roster/student_accounts IDs as well as auth.users
alter table public.school_marks drop constraint if exists school_marks_student_id_fkey;
alter table public.school_marks alter column student_id type text using student_id::text;
