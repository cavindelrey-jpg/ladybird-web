import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { OfflineProvider } from '../context/OfflineContext';
import { AppRoutes } from '../router';
import {
  clearOfflineQueueForUser,
  enqueueOfflineAction,
  loadUiPreferences,
  readOfflineQueue,
  saveUiPreferences,
  syncOfflineQueue,
} from './offlineSync';
import type { AppUserProfile } from '../types/models';
import { DEFAULT_INSTITUTION_ID } from './schoolId';

const { serverRowState, authSessionState } = vi.hoisted(() => ({
  serverRowState: {
    row: null as Record<string, unknown> | null,
    upsertCalled: false,
  },
  authSessionState: {
    userId: 'staff-1' as string | null,
  },
}));

vi.mock('./supabase', () => ({
  APP_CONTENT_BUCKET: 'app-content',
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: {
          session: authSessionState.userId
            ? { user: { id: authSessionState.userId } }
            : null,
        },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    from: vi.fn(() => {
      let op: 'select' | 'upsert' = 'select';
      const builder = {
        select: () => builder,
        upsert: () => {
          op = 'upsert';
          serverRowState.upsertCalled = true;
          return builder;
        },
        eq: () => builder,
        in: () => builder,
        not: () => builder,
        order: () => builder,
        limit: () => builder,
        maybeSingle: async () => ({
          data: serverRowState.row,
          error: null,
        }),
        then: (resolve: (v: unknown) => void) =>
          Promise.resolve(
            op === 'upsert'
              ? { data: [{ id: 'rc-synced-1' }], error: null }
              : { data: [], error: null },
          ).then(resolve),
      };
      return builder;
    }),
  },
}));

const ADMIN_PROFILE: AppUserProfile = {
  id: 'staff-1',
  email: 'admin@cfpmi.edu',
  name: 'CFPMI Admin',
  role: 'school_admin',
  school_role: 'school_admin',
  institution_id: DEFAULT_INSTITUTION_ID,
  school_name: 'CFPMI',
  class_level: '',
  status: 'active',
  is_premium: true,
  entitlement_tier: 'gold',
  photo_url: null,
  bio: '',
  xp_total: 0,
  xp_balance: 0,
  lifetime_xp: 0,
  streak_days: 0,
  week_activity_dates: [],
  teaching_assignments: [],
  class_master_of_class: null,
  created_at: '2026-01-01T00:00:00Z',
};

describe('Desktop PWA Intrinsic Navigation History & Offline Sync Integrity', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    clearOfflineQueueForUser('staff-1');
    serverRowState.row = null;
    serverRowState.upsertCalled = false;
    authSessionState.userId = 'staff-1';
  });

  it('tracks real in-app navigation history with intrinsic Back and Forward controls (not simply jumping to Home)', async () => {
    render(
      <AuthProvider initialProfileOverride={ADMIN_PROFILE}>
        <OfflineProvider>
          <MemoryRouter initialEntries={['/school-connect']}>
            <AppRoutes />
          </MemoryRouter>
        </OfflineProvider>
      </AuthProvider>,
    );

    const backBtn = screen.getByRole('button', { name: 'Go back' });
    const forwardBtn = screen.getByRole('button', { name: 'Go forward' });
    expect(backBtn).toBeDisabled();
    expect(forwardBtn).toBeDisabled();

    // Navigate from /school-connect -> /marks -> /announcements
    fireEvent.click(screen.getByRole('link', { name: /^Marks & Grades$/i }));
    await waitFor(() => {
      expect(backBtn).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole('link', { name: /^Announcements$/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /Daily Notices/i }),
      ).toBeInTheDocument();
    });

    // Click intrinsic Back -> MUST return to /marks (previous page), NOT dashboard!
    fireEvent.click(backBtn);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /Marks & Grades/i }),
      ).toBeInTheDocument();
    });
    expect(forwardBtn).not.toBeDisabled();

    // Click intrinsic Forward -> returns to /announcements
    fireEvent.click(forwardBtn);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /Daily Notices/i }),
      ).toBeInTheDocument();
    });
  }, 15000);

  it('persists non-sensitive UI preferences locally', () => {
    saveUiPreferences({ sidebarCollapsed: true, reportCardScale: '100' });
    const loaded = loadUiPreferences();
    expect(loaded.sidebarCollapsed).toBe(true);
    expect(loaded.reportCardScale).toBe('100');
  });

  it('flags explicit sync conflict instead of silently overwriting a newer or published server record', async () => {
    enqueueOfflineAction({
      userId: 'staff-1',
      kind: 'report_card_draft_remark',
      label: 'Draft Remarks — Amina Bello (Term 1)',
      baseServerUpdatedAt: '2026-10-15T10:00:00Z',
      payload: {
        school_id: DEFAULT_INSTITUTION_ID,
        student_id: 'stu-1',
        student_name: 'Amina Bello',
        class_level: 'Form 5 Science',
        period_key: 'term1',
        academic_year: '2026',
        is_complete: true,
        validation_issues: [],
        class_teacher_name: 'Mr. Tabi',
        class_master_remark: 'Offline remark',
        principal_remark: '',
        conduct_rating: 'Good',
        promotion_decision: 'Promoted',
        weighting_profile_label: 'Form 5 Weighting',
      },
    });

    // Case 1: Server record was updated more recently -> MUST detect conflict & NOT call upsert!
    serverRowState.row = {
      id: 'rc-1',
      workflow_status: 'draft',
      updated_at: '2026-10-16T12:00:00Z',
      class_master_remark: 'Newer server remark',
      principal_remark: '',
    };

    const res1 = await syncOfflineQueue('staff-1');
    expect(res1.conflictCount).toBe(1);
    expect(res1.syncedCount).toBe(0);
    expect(serverRowState.upsertCalled).toBe(false);
    expect(readOfflineQueue('staff-1')[0].status).toBe('conflict');

    // Case 2: Server record was already PUBLISHED -> MUST hard-block even with forceItemId!
    serverRowState.row = {
      id: 'rc-1',
      workflow_status: 'published',
      updated_at: '2026-10-17T12:00:00Z',
      class_master_remark: 'Published remark',
      principal_remark: 'Approved',
    };
    const itemId = readOfflineQueue('staff-1')[0].id;
    const res2 = await syncOfflineQueue('staff-1', { forceItemId: itemId });
    expect(res2.conflictCount).toBe(1);
    expect(serverRowState.upsertCalled).toBe(false);

    // Case 3: No newer server change -> synchronizes cleanly & clears queue!
    serverRowState.row = {
      id: 'rc-1',
      workflow_status: 'draft',
      updated_at: '2026-10-15T09:00:00Z',
      class_master_remark: 'Old remark',
      principal_remark: '',
    };
    const res3 = await syncOfflineQueue('staff-1', { forceItemId: itemId });
    expect(res3.syncedCount).toBe(1);
    expect(res3.remainingQueue).toHaveLength(0);
    expect(serverRowState.upsertCalled).toBe(true);
  });
});
