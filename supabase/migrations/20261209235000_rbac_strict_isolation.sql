-- 20261209235000_rbac_strict_isolation.sql
-- Hardens database-level Role-Based Access Control (RBAC), school-level data
-- isolation, strict read-only parent/student access, and teacher class/subject
-- authorization across the Academia ecosystem (Web + Mobile).
-- Safe to re-run (idempotent).

-- ── 1. Helper: Is the authenticated user a linked parent of p_student_id? ──
create or replace function public.is_parent_of_student(p_student_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.academia_parent_student_links pl
    where pl.parent_id = auth.uid()
      and pl.student_id::text = p_student_id
  );
$$;

-- ── 2. Helper: Does the authenticated parent have a child in p_school_id? ──
create or replace function public.is_parent_in_school(p_school_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.academia_parent_student_links pl
    join public.users su on su.id = pl.student_id
    where pl.parent_id = auth.uid()
      and (pl.school_id::text = p_school_id or su.institution_id::text = p_school_id)
  );
$$;

-- ── 3. Harden get_linked_students() against arbitrary p_parent_id probing ──
create or replace function public.get_linked_students(p_parent_id uuid)
returns table (
  student_id uuid,
  student_name text,
  class_level text,
  institution_id uuid,
  photo_url text
)
language sql
security definer
set search_path = public
stable
as $$
  select u.id, u.name, u.class_level, u.institution_id, u.photo_url
  from public.academia_parent_student_links pl
  join public.users u on u.id = pl.student_id
  where pl.parent_id = p_parent_id
    and (
      p_parent_id = auth.uid()
      or public.has_school_role(pl.school_id, 'school_admin'::user_role)
      or exists (
        select 1 from public.users me
        where me.id = auth.uid() and me.role = 'super_admin'
      )
    );
$$;

-- ── 4. Helper: Can caller write marks for (school, class_level, subject)? ──
create or replace function public.can_teacher_write_mark(
  p_school_id uuid,
  p_class_level text,
  p_subject text
)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_user public.users%rowtype;
  v_has_assignments boolean := false;
begin
  if auth.uid() is null then
    return false;
  end if;

  if public.has_school_role(p_school_id, 'department_admin'::user_role) then
    return true;
  end if;

  if not public.has_school_role(p_school_id, 'lecturer'::user_role) then
    return false;
  end if;

  select * into v_user from public.users where id = auth.uid();
  if not found then
    return false;
  end if;

  -- Check granular teaching_assignments jsonb array if populated
  if v_user.teaching_assignments is not null
     and jsonb_typeof(v_user.teaching_assignments) = 'array'
     and jsonb_array_length(v_user.teaching_assignments) > 0 then
    v_has_assignments := true;
    if exists (
      select 1
      from jsonb_array_elements(v_user.teaching_assignments) elem
      where lower(coalesce(elem->>'classLevel', elem->>'class_level', '')) = lower(coalesce(p_class_level, ''))
        and (
          coalesce(elem->>'subject', '') = ''
          or lower(elem->>'subject') = lower(coalesce(p_subject, ''))
        )
    ) then
      return true;
    end if;
    return false;
  end if;

  -- Fallback: if class_master_of_class is configured on this teacher, scope to that class
  if coalesce(trim(v_user.class_master_of_class), '') <> '' then
    return lower(trim(v_user.class_master_of_class)) = lower(trim(coalesce(p_class_level, '')));
  end if;

  -- Legacy teacher account with no explicit assignments yet: still locked to p_school_id above
  return not v_has_assignments;
end;
$$;

-- ── 5. Harden school_marks trigger + RLS policies ──────────────────────────
create or replace function public.guard_school_mark_student()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  -- Verify caller is authorized for this school, class, and subject
  if not public.can_teacher_write_mark(new.school_id, new.class_level, new.subject) then
    raise exception 'You are not authorized to record marks for % (%) at this school',
      new.subject, new.class_level using errcode = '42501';
  end if;

  -- Verify student belongs to this school (supports users, student_accounts, or school_students)
  if not exists (
    select 1 from public.users s
    where s.id::text = new.student_id::text and s.institution_id = new.school_id
  ) and not exists (
    select 1 from public.student_accounts sa
    where sa.id::text = new.student_id::text and sa.institution_id = new.school_id
  ) and not exists (
    select 1 from public.school_students ss
    where ss.id::text = new.student_id::text and ss.school_id = new.school_id
  ) then
    raise exception 'That student is not enrolled at this school' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_school_mark_student on public.school_marks;
create trigger trg_guard_school_mark_student
  before insert or update on public.school_marks
  for each row execute function public.guard_school_mark_student();

drop policy if exists "school marks select" on public.school_marks;
create policy "school marks select" on public.school_marks
  for select
  using (
    student_id::text = auth.uid()::text
    or public.is_parent_of_student(student_id::text)
    or public.has_school_role(school_id, 'lecturer'::user_role)
  );

drop policy if exists "school marks insert" on public.school_marks;
create policy "school marks insert" on public.school_marks
  for insert
  with check (
    public.has_school_role(school_id, 'lecturer'::user_role)
  );

drop policy if exists "school marks update" on public.school_marks;
create policy "school marks update" on public.school_marks
  for update
  using (public.has_school_role(school_id, 'lecturer'::user_role))
  with check (public.has_school_role(school_id, 'lecturer'::user_role));

drop policy if exists "school marks delete" on public.school_marks;
create policy "school marks delete" on public.school_marks
  for delete
  using (public.has_school_role(school_id, 'lecturer'::user_role));

-- ── 6. Lock down school_classes & school_students (School Admin writes only) ──
do $$
begin
  if to_regclass('public.school_classes') is not null then
    alter table public.school_classes enable row level security;

    drop policy if exists "school members can read classes" on public.school_classes;
    create policy "school members can read classes" on public.school_classes
      for select using (
        public.has_school_role(school_id, 'student'::user_role)
        or public.is_parent_in_school(school_id::text)
      );

    drop policy if exists "school staff can write classes" on public.school_classes;
    create policy "school admins can write classes" on public.school_classes
      for all using (
        public.has_school_role(school_id, 'school_admin'::user_role)
      ) with check (
        public.has_school_role(school_id, 'school_admin'::user_role)
      );
  end if;

  if to_regclass('public.school_students') is not null then
    alter table public.school_students enable row level security;

    drop policy if exists "school staff manage students" on public.school_students;
    drop policy if exists "school staff read students" on public.school_students;
    drop policy if exists "school admins write students" on public.school_students;

    create policy "school staff read students" on public.school_students
      for select using (
        public.has_school_role(school_id, 'lecturer'::user_role)
      );

    create policy "school admins write students" on public.school_students
      for all using (
        public.has_school_role(school_id, 'school_admin'::user_role)
      ) with check (
        public.has_school_role(school_id, 'school_admin'::user_role)
      );
  end if;
end $$;

-- ── 7. Strict Read-Only Parent/Student Access on attendance_records ────────
do $$
begin
  if to_regclass('public.attendance_records') is not null then
    alter table public.attendance_records enable row level security;

    drop policy if exists "attendance select" on public.attendance_records;
    drop policy if exists "attendance_records_select" on public.attendance_records;
    drop policy if exists "attendance_records_write" on public.attendance_records;
    drop policy if exists "rbac_attendance_select" on public.attendance_records;
    drop policy if exists "rbac_attendance_write" on public.attendance_records;

    create policy "rbac_attendance_select" on public.attendance_records
      for select using (
        student_id::text = auth.uid()::text
        or public.is_parent_of_student(student_id::text)
        or exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('lecturer', 'department_admin', 'school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = attendance_records.school_id::text)
        )
      );

    create policy "rbac_attendance_write" on public.attendance_records
      for all using (
        exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('lecturer', 'department_admin', 'school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = attendance_records.school_id::text)
        )
      ) with check (
        exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('lecturer', 'department_admin', 'school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = attendance_records.school_id::text)
        )
      );
  end if;
end $$;

-- ── 8. Strict School-Admin Writes + Parent/Student Read-Only on fee_ledger ─
do $$
begin
  if to_regclass('public.fee_ledger') is not null then
    alter table public.fee_ledger enable row level security;

    drop policy if exists "fee_ledger_select" on public.fee_ledger;
    drop policy if exists "fee_ledger_write" on public.fee_ledger;
    drop policy if exists "rbac_fee_ledger_select" on public.fee_ledger;
    drop policy if exists "rbac_fee_ledger_write" on public.fee_ledger;

    create policy "rbac_fee_ledger_select" on public.fee_ledger
      for select using (
        student_id::text = auth.uid()::text
        or public.is_parent_of_student(student_id::text)
        or exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = fee_ledger.school_id::text)
        )
      );

    create policy "rbac_fee_ledger_write" on public.fee_ledger
      for all using (
        exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = fee_ledger.school_id::text)
        )
      ) with check (
        exists (
          select 1 from public.users u
          where u.id = auth.uid()
            and u.role in ('school_admin', 'super_admin')
            and (u.role = 'super_admin' or u.institution_id::text = fee_ledger.school_id::text)
        )
      );
  end if;
end $$;

-- ── 9. School Calendar Events & Timetable Write Restrictions ───────────────
do $$
begin
  if to_regclass('public.school_calendar_events') is not null then
    alter table public.school_calendar_events enable row level security;

    drop policy if exists "school_calendar_events_select" on public.school_calendar_events;
    drop policy if exists "school_calendar_events_write" on public.school_calendar_events;
    drop policy if exists "rbac_calendar_select" on public.school_calendar_events;
    drop policy if exists "rbac_calendar_write" on public.school_calendar_events;

    create policy "rbac_calendar_select" on public.school_calendar_events
      for select using (
        public.has_school_role(school_id, 'student'::user_role)
        or public.is_parent_in_school(school_id::text)
      );

    create policy "rbac_calendar_write" on public.school_calendar_events
      for all using (
        public.has_school_role(school_id, 'school_admin'::user_role)
      ) with check (
        public.has_school_role(school_id, 'school_admin'::user_role)
      );
  end if;

  if to_regclass('public.school_timetable_slots') is not null then
    drop policy if exists "school timetable insert" on public.school_timetable_slots;
    drop policy if exists "school timetable update" on public.school_timetable_slots;
    drop policy if exists "school timetable delete" on public.school_timetable_slots;
    drop policy if exists "rbac_timetable_write" on public.school_timetable_slots;

    create policy "rbac_timetable_write" on public.school_timetable_slots
      for all using (
        public.has_school_role(school_id, 'department_admin'::user_role)
      ) with check (
        public.has_school_role(school_id, 'department_admin'::user_role)
      );
  end if;
end $$;
