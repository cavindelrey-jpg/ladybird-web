import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory mock simulating live CFPMI Supabase where `school_students` & `school_classes`
// return PGRST205 (missing table), while `student_accounts` and `school_subjects` exist live.
type Row = Record<string, unknown>;

const dbState = {
  student_accounts: [] as Row[],
  school_subjects: [] as Row[],
  users: [] as Row[],
  rlsDenyNextInsert: false,
};

let seq = 1;

function makeBuilder(table: string) {
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  let payload: unknown = null;
  const filters: Array<(r: Row) => boolean> = [];

  const execute = async (): Promise<{
    data: Row[] | null;
    error: { code?: string; message: string } | null;
  }> => {
    if (table === 'school_students' || table === 'school_classes') {
      return {
        data: null,
        error: {
          code: 'PGRST205',
          message: `Could not find the table 'public.${table}' in the schema cache`,
        },
      };
    }

    const store =
      table === 'student_accounts'
        ? dbState.student_accounts
        : table === 'school_subjects'
          ? dbState.school_subjects
          : dbState.users;

    if (op === 'select') {
      const matched = store.filter((r) => filters.every((fn) => fn(r)));
      return { data: matched.map((r) => ({ ...r })), error: null };
    }

    if (op === 'insert') {
      if (dbState.rlsDenyNextInsert) {
        dbState.rlsDenyNextInsert = false;
        return { data: [], error: null }; // simulates silent RLS 0-row return
      }
      const rows = (Array.isArray(payload) ? payload : [payload]) as Row[];
      const inserted = rows.map((r) => {
        const idKey = table === 'student_accounts' ? 'account_id' : 'id';
        const copy: Row = {
          [idKey]: r[idKey] ?? `${table}-${seq++}`,
          created_at: new Date().toISOString(),
          ...r,
        };
        store.push(copy);
        return { ...copy };
      });
      return { data: inserted, error: null };
    }

    if (op === 'update') {
      const patch = payload as Row;
      const updated: Row[] = [];
      for (const r of store) {
        if (filters.every((fn) => fn(r))) {
          Object.assign(r, patch);
          updated.push({ ...r });
        }
      }
      return { data: updated, error: null };
    }

    if (op === 'delete') {
      const removed: Row[] = [];
      for (let i = store.length - 1; i >= 0; i--) {
        if (filters.every((fn) => fn(store[i]))) {
          removed.push({ ...store[i] });
          store.splice(i, 1);
        }
      }
      return { data: removed, error: null };
    }

    return { data: [], error: null };
  };

  const builder = {
    select: () => builder,
    insert: (p: unknown) => {
      op = 'insert';
      payload = p;
      return builder;
    },
    upsert: (p: unknown) => {
      op = 'insert';
      payload = p;
      return builder;
    },
    update: (p: unknown) => {
      op = 'update';
      payload = p;
      return builder;
    },
    delete: () => {
      op = 'delete';
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters.push((r) => r[col] === val);
      return builder;
    },
    or: () => builder,
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => {
      const res = await execute();
      return { data: res.data?.[0] ?? null, error: res.error };
    },
    then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) =>
      execute().then(resolve, reject),
  };
  return builder;
}

vi.mock('../lib/supabase', () => ({
  APP_CONTENT_BUCKET: 'app-content',
  supabase: {
    from: (table: string) => makeBuilder(table),
  },
}));

import {
  createSchoolClass,
  deleteSchoolClass,
  deleteSchoolStudent,
  fetchSchoolClasses,
  fetchSchoolStudents,
  updateSchoolStudent,
  upsertSchoolStudents,
} from './schoolApi';

describe('schoolApi permanent Postgres persistence & fallback verification', () => {
  const SCHOOL_ID = '446007a8-4389-40eb-bfa7-5452541b5a1f';

  beforeEach(() => {
    dbState.student_accounts = [];
    dbState.school_subjects = [];
    dbState.users = [];
    dbState.rlsDenyNextInsert = false;
    seq = 1;
  });

  it('persists manual single-student registration, inline edit, and survives re-fetch (logout/login)', async () => {
    // 1. Manually register a single student
    const createRes = await upsertSchoolStudents(SCHOOL_ID, [
      {
        student_name: 'Nadia Fokam',
        class_level: 'Upper Sixth Science',
        matricule: 'CF-2026-001',
        parent_contact: '+237 670 11 22 33',
        gender: 'F',
        email: 'nadia.fokam@cfpmi.edu',
      },
    ]);
    expect(createRes.error).toBeNull();
    expect(createRes.count).toBe(1);
    expect(dbState.student_accounts).toHaveLength(1);

    // 2. Reload from DB (simulating fresh session after logout & re-login)
    const afterLogin1 = await fetchSchoolStudents(SCHOOL_ID);
    expect(afterLogin1.error).toBeNull();
    expect(afterLogin1.data).toHaveLength(1);
    const saved = afterLogin1.data[0];
    expect(saved.student_name).toBe('Nadia Fokam');
    expect(saved.class_level).toBe('Upper Sixth Science');
    expect(saved.matricule).toBe('CF-2026-001');
    expect(saved.parent_contact).toBe('+237 670 11 22 33');
    expect(saved.gender).toBe('F');

    // 3. Edit student record inline
    const editRes = await updateSchoolStudent(saved, {
      student_name: 'Nadia Fokam Mbarga',
      class_level: 'Lower Sixth Science',
      matricule: 'CF-2026-009',
      parent_contact: '+237 699 44 55 66',
      gender: 'F',
      email: 'nadia.mbarga@cfpmi.edu',
    });
    expect(editRes.error).toBeNull();

    // 4. Reload again after simulated logout/login and verify updated data persisted
    const afterLogin2 = await fetchSchoolStudents(SCHOOL_ID);
    expect(afterLogin2.data).toHaveLength(1);
    expect(afterLogin2.data[0].student_name).toBe('Nadia Fokam Mbarga');
    expect(afterLogin2.data[0].class_level).toBe('Lower Sixth Science');
    expect(afterLogin2.data[0].matricule).toBe('CF-2026-009');
    expect(afterLogin2.data[0].parent_contact).toBe('+237 699 44 55 66');

    // 5. Delete individual student record
    const delRes = await deleteSchoolStudent(saved);
    expect(delRes.error).toBeNull();
    const afterDelete = await fetchSchoolStudents(SCHOOL_ID);
    expect(afterDelete.data).toHaveLength(0);
  });

  it('persists bulk Excel-imported student records through the exact same DB pipeline', async () => {
    const bulkRes = await upsertSchoolStudents(SCHOOL_ID, [
      { student_name: 'Jean-Paul Tchoua', class_level: 'Form 5A', matricule: 'CF-101' },
      { student_name: 'Amina Bello', class_level: 'Form 5A', matricule: 'CF-102' },
      { student_name: 'Kevin Ndongo', class_level: 'Form 5B', matricule: 'CF-103' },
    ]);
    expect(bulkRes.error).toBeNull();
    expect(bulkRes.count).toBe(3);

    // Re-fetch after fresh session
    const fetched = await fetchSchoolStudents(SCHOOL_ID);
    expect(fetched.error).toBeNull();
    expect(fetched.data.map((s) => s.student_name)).toEqual([
      'Amina Bello',
      'Jean-Paul Tchoua',
      'Kevin Ndongo',
    ]);
  });

  it('reports explicit error instead of false success when RLS rejects a write', async () => {
    dbState.rlsDenyNextInsert = true;
    const res = await upsertSchoolStudents(SCHOOL_ID, [
      { student_name: 'Blocked Student', class_level: 'Form 1A' },
    ]);
    expect(res.count).toBe(0);
    expect(res.error).toMatch(/permission|RLS|rejected/i);
  });

  it('persists classes via school_subjects fallback when school_classes table is missing', async () => {
    const createRes = await createSchoolClass({
      schoolId: SCHOOL_ID,
      name: 'Upper Sixth Arts',
      programme: 'Humanities',
    });
    expect(createRes.error).toBeNull();
    expect(createRes.data?.name).toBe('Upper Sixth Arts');

    const classesList = await fetchSchoolClasses(SCHOOL_ID);
    expect(classesList.map((c) => c.name)).toContain('Upper Sixth Arts');

    const delRes = await deleteSchoolClass(createRes.data!);
    expect(delRes.error).toBeNull();

    const afterDel = await fetchSchoolClasses(SCHOOL_ID);
    expect(afterDel.map((c) => c.name)).not.toContain('Upper Sixth Arts');
  });
});
