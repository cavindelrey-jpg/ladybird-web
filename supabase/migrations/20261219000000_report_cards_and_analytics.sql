-- 20261219000000_report_cards_and_analytics.sql
-- CFPMI WEB — Report Card, Academic Results, Class-Specific Weighting,
-- Validation/Approval/Publication Workflow, Snapshot Preservation & Amendments.
-- Idempotent & safe to re-run. Strictly enforces multi-tenant school isolation & RBAC.

-- ── 0. Optional per-subject teacher remark column on existing school_marks ───
alter table if exists public.school_marks
  add column if not exists teacher_remark text not null default '';

-- ── 1. Class-Specific Weighting Profiles (`class_weighting_profiles`) ────────
-- Distinguishes Upper Primary, Lower Secondary, Form 4, Form 5, Upper Secondary,
-- and custom vocational classes. Never invents weights silently; `is_configured`
-- tracks whether an authorized admin has established the weighting rules.
create table if not exists public.class_weighting_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.institutions(id) on delete cascade,
  class_level text not null,
  academic_year text not null,
  class_tier text not null default 'custom'
    check (class_tier in ('upper_primary', 'lower_secondary', 'form_4', 'form_5', 'upper_secondary', 'custom')),
  profile_name text not null,
  weighting_method text not null default 'subject_coefficients'
    check (weighting_method in ('subject_coefficients', 'equal_unweighted')),
  pass_threshold_on_20 double precision not null default 10
    check (pass_threshold_on_20 > 0 and pass_threshold_on_20 <= 20),
  excellence_threshold_on_20 double precision not null default 14
    check (excellence_threshold_on_20 >= 10 and excellence_threshold_on_20 <= 20),
  required_subjects text[] not null default '{}',
  is_configured boolean not null default false,
  reference_source text not null default 'Pending Golden Board / Admin Configuration',
  notes text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint class_weighting_profiles_unique unique (school_id, class_level, academic_year)
);

create index if not exists class_weighting_profiles_school_year_idx
  on public.class_weighting_profiles (school_id, academic_year);

alter table public.class_weighting_profiles enable row level security;

drop policy if exists "class_weighting_profiles_select" on public.class_weighting_profiles;
create policy "class_weighting_profiles_select" on public.class_weighting_profiles
  for select using (
    public.has_school_role(school_id, 'student'::user_role)
    or public.is_parent_in_school(school_id::text)
  );

drop policy if exists "class_weighting_profiles_admin_write" on public.class_weighting_profiles;
create policy "class_weighting_profiles_admin_write" on public.class_weighting_profiles
  for all using (
    public.has_school_role(school_id, 'department_admin'::user_role)
  ) with check (
    public.has_school_role(school_id, 'department_admin'::user_role)
  );

-- ── 2. Subject-Specific Weights (`subject_coefficients`) ─────────────────────
create table if not exists public.subject_coefficients (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.institutions(id) on delete cascade,
  class_level text not null,
  subject text not null,
  academic_year text not null,
  coefficient double precision not null default 1 check (coefficient > 0 and coefficient <= 20),
  category text not null default 'Core',
  is_required boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint subject_coefficients_unique unique (school_id, class_level, subject, academic_year)
);

alter table if exists public.subject_coefficients
  add column if not exists is_required boolean not null default false;

create index if not exists subject_coefficients_school_class_idx
  on public.subject_coefficients (school_id, class_level, academic_year);

alter table public.subject_coefficients enable row level security;

drop policy if exists "subject_coefficients_select" on public.subject_coefficients;
create policy "subject_coefficients_select" on public.subject_coefficients
  for select using (
    public.has_school_role(school_id, 'student'::user_role)
    or public.is_parent_in_school(school_id::text)
  );

drop policy if exists "subject_coefficients_write" on public.subject_coefficients;
drop policy if exists "subject_coefficients_admin_write" on public.subject_coefficients;
create policy "subject_coefficients_admin_write" on public.subject_coefficients
  for all using (
    public.has_school_role(school_id, 'department_admin'::user_role)
  ) with check (
    public.has_school_role(school_id, 'department_admin'::user_role)
  );

-- ── 3. Official Report Card Workflow & Immutable Snapshots ───────────────────
create table if not exists public.report_card_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.institutions(id) on delete cascade,
  student_id text not null,
  class_level text not null default '',
  period_key text not null,
  academic_year text not null,
  workflow_status text not null default 'draft'
    check (workflow_status in ('draft', 'validated', 'approved', 'published', 'amended')),
  version_number integer not null default 1 check (version_number >= 1),
  is_complete boolean not null default false,
  validation_issues jsonb not null default '[]'::jsonb,
  class_teacher_name text not null default '',
  class_master_remark text not null default '',
  principal_remark text not null default '',
  conduct_rating text not null default 'Good'
    check (conduct_rating in ('Excellent', 'Very Good', 'Good', 'Fair', 'Needs Improvement')),
  promotion_decision text not null default 'Pending'
    check (promotion_decision in ('Promoted', 'Promoted on Trial', 'Repeat', 'Pending')),
  weighting_profile_label text not null default '',
  published_snapshot jsonb,
  validated_by uuid references auth.users(id),
  validated_at timestamptz,
  approved_by uuid references auth.users(id),
  approved_by_name text not null default '',
  approved_at timestamptz,
  published_by uuid references auth.users(id),
  published_by_name text not null default '',
  published_at timestamptz,
  last_amended_by uuid references auth.users(id),
  last_amended_by_name text not null default '',
  last_amended_at timestamptz,
  last_amendment_reason text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint report_card_records_unique unique (school_id, student_id, period_key, academic_year)
);

create index if not exists report_card_records_school_period_idx
  on public.report_card_records (school_id, period_key, academic_year);

create index if not exists report_card_records_student_idx
  on public.report_card_records (student_id, academic_year);

alter table public.report_card_records enable row level security;

-- Backend guard trigger:
--  1. Only school_admin / department_admin / super_admin may approve, publish, or amend.
--  2. Cannot publish an incomplete record or one without a snapshot.
--  3. Published/amended records cannot be silently modified without incrementing version_number and providing a reason.
create or replace function public.guard_report_card_workflow()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_is_admin boolean;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  v_is_admin := public.has_school_role(new.school_id, 'department_admin'::user_role);

  -- Only admins can transition into approved, published, or amended states
  if new.workflow_status in ('approved', 'published', 'amended') and not v_is_admin then
    raise exception 'Only authorized school administrators can approve, publish, or amend report cards.'
      using errcode = '42501';
  end if;

  -- Block publishing incomplete records or records missing a frozen snapshot
  if new.workflow_status in ('published', 'amended') then
    if not new.is_complete then
      raise exception 'Incomplete academic records cannot be published.'
        using errcode = '22023';
    end if;
    if new.published_snapshot is null then
      raise exception 'A frozen historical snapshot is required to publish a report card.'
        using errcode = '22023';
    end if;
  end if;

  -- Prevent silent mutation of an already-released report card
  if tg_op = 'UPDATE' and old.workflow_status in ('published', 'amended') then
    if not v_is_admin then
      raise exception 'Published report cards are locked. Only an administrator may issue an explicit amendment.'
        using errcode = '42501';
    end if;
    if new.workflow_status <> 'amended'
       or new.version_number <= old.version_number
       or coalesce(trim(new.last_amendment_reason), '') = '' then
      raise exception 'Modifying a released report card requires an explicit amendment reason and incremented version.'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_report_card_workflow on public.report_card_records;
create trigger trg_guard_report_card_workflow
  before insert or update on public.report_card_records
  for each row execute function public.guard_report_card_workflow();

-- CRITICAL RBAC: Students & Parents can ONLY view PUBLISHED or AMENDED report cards!
drop policy if exists "report_card_records_select" on public.report_card_records;
create policy "report_card_records_select" on public.report_card_records
  for select using (
    public.has_school_role(school_id, 'lecturer'::user_role)
    or (
      workflow_status in ('published', 'amended')
      and (
        student_id = auth.uid()::text
        or public.is_parent_of_student(student_id)
      )
    )
  );

drop policy if exists "report_card_records_staff_insert" on public.report_card_records;
create policy "report_card_records_staff_insert" on public.report_card_records
  for insert with check (
    public.has_school_role(school_id, 'lecturer'::user_role)
  );

drop policy if exists "report_card_records_staff_update" on public.report_card_records;
create policy "report_card_records_staff_update" on public.report_card_records
  for update using (
    public.has_school_role(school_id, 'lecturer'::user_role)
  ) with check (
    public.has_school_role(school_id, 'lecturer'::user_role)
  );

drop policy if exists "report_card_records_admin_delete" on public.report_card_records;
create policy "report_card_records_admin_delete" on public.report_card_records
  for delete using (
    public.has_school_role(school_id, 'school_admin'::user_role)
    and workflow_status not in ('published', 'amended')
  );

-- ── 4. Append-Only Amendment Audit Trail (`report_card_amendments`) ──────────
create table if not exists public.report_card_amendments (
  id uuid primary key default gen_random_uuid(),
  report_card_id uuid references public.report_card_records(id) on delete cascade,
  school_id uuid not null references public.institutions(id) on delete cascade,
  student_id text not null,
  class_level text not null default '',
  period_key text not null,
  academic_year text not null,
  version_number integer not null check (version_number >= 2),
  previous_snapshot jsonb not null,
  amended_snapshot jsonb not null,
  reason text not null check (length(trim(reason)) > 0),
  amended_by uuid references auth.users(id),
  amended_by_name text not null default '',
  amended_at timestamptz not null default now()
);

create index if not exists report_card_amendments_lookup_idx
  on public.report_card_amendments (school_id, student_id, period_key, academic_year);

alter table public.report_card_amendments enable row level security;

drop policy if exists "report_card_amendments_select" on public.report_card_amendments;
create policy "report_card_amendments_select" on public.report_card_amendments
  for select using (
    public.has_school_role(school_id, 'lecturer'::user_role)
    or student_id = auth.uid()::text
    or public.is_parent_of_student(student_id)
  );

drop policy if exists "report_card_amendments_admin_insert" on public.report_card_amendments;
create policy "report_card_amendments_admin_insert" on public.report_card_amendments
  for insert with check (
    public.has_school_role(school_id, 'department_admin'::user_role)
  );

-- Enable realtime on report_card_records & class_weighting_profiles
do $$
begin
  alter publication supabase_realtime add table public.report_card_records;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.class_weighting_profiles;
exception when duplicate_object then null;
end $$;

NOTIFY pgrst, 'reload schema';
