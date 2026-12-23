/**
 * Safe Offline Preference Storage & Concurrency-Checked Action Queue for CFPMI Web.
 *
 * Security & Integrity Guarantees:
 * - Only stores non-sensitive UI preferences and explicit user-authored pending mutations.
 * - Never indiscriminately caches student marks, financial records, or PII.
 * - Enforces optimistic concurrency checks against server `updated_at` / `workflow_status`
 *   before syncing queued items, surfacing conflicts explicitly instead of silently overwriting.
 * - Respects Supabase Auth & RLS strictly and clears user-scoped queues on sign-out.
 */

import { BRAND } from '../config/brand';
import { supabase } from './supabase';
import { resolveSchoolId } from './schoolId';
import type {
  ConductRating,
  PromotionDecision,
  ValidationIssue,
} from './academicAnalytics';

const UI_PREFS_KEY = `${BRAND.id}_desktop_ui_prefs_v1`;
const QUEUE_KEY_PREFIX = `${BRAND.id}_offline_sync_queue_v1_`;

export interface DesktopUiPreferences {
  sidebarCollapsed: boolean;
  lastVisitedPath: string;
  reportCardScale: '20' | '100';
}

const DEFAULT_UI_PREFS: DesktopUiPreferences = {
  sidebarCollapsed: false,
  lastVisitedPath: '/',
  reportCardScale: '20',
};

export function loadUiPreferences(): DesktopUiPreferences {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    const parsed = JSON.parse(raw) as Partial<DesktopUiPreferences>;
    return {
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      lastVisitedPath:
        typeof parsed.lastVisitedPath === 'string' &&
        parsed.lastVisitedPath.startsWith('/')
          ? parsed.lastVisitedPath
          : '/',
      reportCardScale: parsed.reportCardScale === '100' ? '100' : '20',
    };
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPreferences(patch: Partial<DesktopUiPreferences>): DesktopUiPreferences {
  const next = { ...loadUiPreferences(), ...patch };
  try {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

// ─── Safe Offline Action Queue ──────────────────────────────────────────────

export type OfflineActionKind = 'report_card_draft_remark';

export type OfflineItemStatus =
  | 'pending_sync'
  | 'syncing'
  | 'conflict'
  | 'failed'
  | 'synced';

export interface ReportCardDraftRemarkPayload {
  school_id: string;
  student_id: string;
  student_name: string;
  class_level: string;
  period_key: string;
  academic_year: string;
  is_complete: boolean;
  validation_issues: ValidationIssue[];
  class_teacher_name: string;
  class_master_remark: string;
  principal_remark: string;
  conduct_rating: ConductRating;
  promotion_decision: PromotionDecision;
  weighting_profile_label: string;
}

export interface OfflineQueuedAction {
  id: string;
  userId: string;
  kind: OfflineActionKind;
  label: string;
  payload: ReportCardDraftRemarkPayload;
  /** Server timestamp known at the time the user edited offline (for conflict detection). */
  baseServerUpdatedAt: string | null;
  createdAt: string;
  status: OfflineItemStatus;
  errorMessage?: string | null;
  conflictDetails?: {
    serverUpdatedAt: string | null;
    serverWorkflowStatus: string;
    serverClassMasterRemark: string;
    serverPrincipalRemark: string;
    reason: string;
  } | null;
}

function queueStorageKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function readOfflineQueue(userId: string | null | undefined): OfflineQueuedAction[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(queueStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

export function writeOfflineQueue(
  userId: string,
  items: OfflineQueuedAction[],
): void {
  try {
    localStorage.setItem(queueStorageKey(userId), JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function clearOfflineQueueForUser(userId: string | null | undefined): void {
  if (!userId) return;
  try {
    localStorage.removeItem(queueStorageKey(userId));
  } catch {
    // ignore
  }
}

export function enqueueOfflineAction(params: {
  userId: string;
  kind: OfflineActionKind;
  label: string;
  payload: ReportCardDraftRemarkPayload;
  baseServerUpdatedAt: string | null;
}): OfflineQueuedAction {
  const existing = readOfflineQueue(params.userId);
  // Deduplicate pending edits to the exact same report card so only the latest local draft is queued
  const dedupeKey = `${params.kind}:${params.payload.student_id}:${params.payload.period_key}:${params.payload.academic_year}`;
  const filtered = existing.filter(
    (item) =>
      `${item.kind}:${item.payload.student_id}:${item.payload.period_key}:${item.payload.academic_year}` !==
      dedupeKey,
  );

  const entry: OfflineQueuedAction = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: params.userId,
    kind: params.kind,
    label: params.label,
    payload: params.payload,
    baseServerUpdatedAt: params.baseServerUpdatedAt,
    createdAt: new Date().toISOString(),
    status: 'pending_sync',
    errorMessage: null,
    conflictDetails: null,
  };

  filtered.push(entry);
  writeOfflineQueue(params.userId, filtered);
  return entry;
}

export interface SyncExecutionResult {
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  remainingQueue: OfflineQueuedAction[];
}

/**
 * Synchronizes queued offline mutations against Supabase with strict conflict detection.
 * - Never silently overwrites newer server records (`server.updated_at > baseServerUpdatedAt`).
 * - Never overwrites already-published/amended report cards.
 * - Respects active Supabase Auth session & RLS policies strictly.
 */
export async function syncOfflineQueue(
  userId: string,
  options?: { forceItemId?: string },
): Promise<SyncExecutionResult> {
  const queue = readOfflineQueue(userId);
  if (queue.length === 0) {
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, remainingQueue: [] };
  }

  // Verify live authenticated session before attempting sync (never bypass auth)
  const { data: sessionRes } = await supabase.auth.getSession();
  if (!sessionRes.session || sessionRes.session.user.id !== userId) {
    const updated = queue.map((item) => ({
      ...item,
      status: 'failed' as const,
      errorMessage: 'Active authenticated session required to synchronize.',
    }));
    writeOfflineQueue(userId, updated);
    return {
      syncedCount: 0,
      conflictCount: 0,
      failedCount: updated.length,
      remainingQueue: updated,
    };
  }

  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;
  const remaining: OfflineQueuedAction[] = [];

  for (const item of queue) {
    if (
      item.status === 'conflict' &&
      options?.forceItemId !== item.id
    ) {
      conflictCount++;
      remaining.push(item);
      continue;
    }

    if (item.kind === 'report_card_draft_remark') {
      const p = item.payload;
      const sid = resolveSchoolId(p.school_id);

      // Step 1: Fetch current server state for explicit optimistic concurrency check
      const { data: serverRow, error: readErr } = await supabase
        .from('report_card_records')
        .select(
          'id, workflow_status, updated_at, class_master_remark, principal_remark',
        )
        .eq('school_id', sid)
        .eq('student_id', p.student_id)
        .eq('period_key', p.period_key)
        .eq('academic_year', p.academic_year)
        .maybeSingle();

      if (readErr) {
        failedCount++;
        remaining.push({
          ...item,
          status: 'failed',
          errorMessage: readErr.message,
        });
        continue;
      }

      if (serverRow) {
        const srvStatus = String(serverRow.workflow_status ?? 'draft');
        const srvUpdated = serverRow.updated_at
          ? String(serverRow.updated_at)
          : null;

        // Hard block: never overwrite a published or amended official report card!
        if (srvStatus === 'published' || srvStatus === 'amended') {
          conflictCount++;
          remaining.push({
            ...item,
            status: 'conflict',
            conflictDetails: {
              serverUpdatedAt: srvUpdated,
              serverWorkflowStatus: srvStatus,
              serverClassMasterRemark: String(
                serverRow.class_master_remark ?? '',
              ),
              serverPrincipalRemark: String(serverRow.principal_remark ?? ''),
              reason:
                'This report card was officially published while you were offline. Local draft changes cannot overwrite a released document.',
            },
          });
          continue;
        }

        // Optimistic concurrency conflict check (unless user explicitly chose forceItemId)
        const serverIsNewer =
          srvUpdated &&
          (!item.baseServerUpdatedAt ||
            new Date(srvUpdated).getTime() >
              new Date(item.baseServerUpdatedAt).getTime());

        if (serverIsNewer && options?.forceItemId !== item.id) {
          conflictCount++;
          remaining.push({
            ...item,
            status: 'conflict',
            conflictDetails: {
              serverUpdatedAt: srvUpdated,
              serverWorkflowStatus: srvStatus,
              serverClassMasterRemark: String(
                serverRow.class_master_remark ?? '',
              ),
              serverPrincipalRemark: String(serverRow.principal_remark ?? ''),
              reason:
                'A newer update was saved on the server while you were offline. Review both versions before deciding.',
            },
          });
          continue;
        }
      }

      // Step 2: Safe upsert (RLS enforced server-side)
      const now = new Date().toISOString();
      const { data: savedRows, error: writeErr } = await supabase
        .from('report_card_records')
        .upsert(
          {
            school_id: sid,
            student_id: p.student_id,
            class_level: p.class_level,
            period_key: p.period_key,
            academic_year: p.academic_year,
            workflow_status: p.is_complete ? 'validated' : 'draft',
            is_complete: p.is_complete,
            validation_issues: p.validation_issues,
            class_teacher_name: p.class_teacher_name,
            class_master_remark: p.class_master_remark,
            principal_remark: p.principal_remark,
            conduct_rating: p.conduct_rating,
            promotion_decision: p.promotion_decision,
            weighting_profile_label: p.weighting_profile_label,
            updated_by: userId,
            updated_at: now,
          },
          { onConflict: 'school_id,student_id,period_key,academic_year' },
        )
        .select('id');

      if (writeErr || !savedRows || savedRows.length === 0) {
        failedCount++;
        remaining.push({
          ...item,
          status: 'failed',
          errorMessage:
            writeErr?.message ||
            'Server RLS policy rejected synchronizing this queued edit.',
        });
        continue;
      }

      syncedCount++;
    }
  }

  writeOfflineQueue(userId, remaining);
  return {
    syncedCount,
    conflictCount,
    failedCount,
    remainingQueue: remaining,
  };
}
