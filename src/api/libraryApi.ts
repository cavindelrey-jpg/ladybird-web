import { APP_CONTENT_BUCKET, supabase } from '../lib/supabase';
import type {
  AcademicContent,
  ContentType,
  LibraryFolder,
} from '../types/models';

export const TRASH_TAG = '__trashed__';

export function isTrashedItem(item: Pick<AcademicContent, 'tags'>): boolean {
  return Array.isArray(item.tags) && item.tags.includes(TRASH_TAG);
}

export function visibleTags(tags: string[] | null | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((t) => t && t !== TRASH_TAG);
}

export interface ParsedFileMetadata {
  title: string;
  subject: string;
  level: string;
  examBoard: string;
  year: number | null;
  contentType: ContentType;
  isSolution: boolean;
  pairingKey: string;
}

const KNOWN_SUBJECTS = [
  'Mathematics',
  'Additional Mathematics',
  'Further Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Economics',
  'Geography',
  'History',
  'Literature',
  'English',
  'French',
  'Electrotechnics',
  'Electronics',
  'Mechanics',
  'Mechanical Engineering',
  'Civil Engineering',
  'Technical Drawing',
  'Accounting',
  'Commerce',
  'Philosophy',
  'Geology',
  'ICT',
];

const SOLUTION_REGEX =
  /\b(solution|solutions|marking\s*guide|mark\s*scheme|answer|answers|corrige|corrig[eé]|ms|key)\b/i;

export function parseFilenameMetadata(filename: string): ParsedFileMetadata {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

  const yearMatch = spaced.match(/\b(19\d{2}|20[0-3]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  let examBoard = '';
  if (/\bgce\b/i.test(spaced)) examBoard = 'GCE';
  else if (/\bbac(calaureat|calaur[eé]at)?\b/i.test(spaced)) examBoard = 'Baccalauréat';
  else if (/\bcap\b/i.test(spaced)) examBoard = 'CAP';
  else if (/\bbts\b/i.test(spaced)) examBoard = 'BTS';
  else if (/\bprobatoire\b/i.test(spaced)) examBoard = 'Probatoire';

  let level = '';
  if (/\b(a[\s-]?level|advanced\s*level|upper\s*sixth|terminale)\b/i.test(spaced)) {
    level = 'A-Level';
  } else if (/\b(o[\s-]?level|ordinary\s*level|form\s*5)\b/i.test(spaced)) {
    level = 'O-Level';
  } else if (/\b(bts|hnd|higher)\b/i.test(spaced)) {
    level = 'Higher Diploma';
  } else if (/\b(cap|bt|vocational|technical)\b/i.test(spaced)) {
    level = 'Vocational';
  }

  const subject =
    KNOWN_SUBJECTS.find((s) => new RegExp(`\\b${s}\\b`, 'i').test(spaced)) ?? '';

  const isSolution = SOLUTION_REGEX.test(spaced);

  let contentType: ContentType = 'note';
  if (
    isSolution ||
    /\b(paper\s*[1234]|p[1234]|past\s*paper|exam|gce|bac|cap|bts)\b/i.test(spaced)
  ) {
    contentType = 'pastPaper';
  } else if (/\b(book|textbook|manual|handbook|guide)\b/i.test(spaced)) {
    contentType = 'book';
  } else if (/\.pptx?$/i.test(filename)) {
    contentType = 'presentation';
  } else if (/\.(mp4|webm|mov|mkv)$/i.test(filename)) {
    contentType = 'video';
  }

  const paperMatch = spaced.match(/\b(paper\s*\d|p\d)\b/i);
  const paperTag = paperMatch
    ? paperMatch[1].toLowerCase().replace(/\s+/g, '').replace(/^paper/, 'p')
    : '';
  const strippedForPair = spaced
    .replace(SOLUTION_REGEX, '')
    .replace(/\b(question|questions|qp|exam)\b/gi, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();

  const pairingKey =
    [subject.toLowerCase(), year ?? '', paperTag].filter(Boolean).join('|') ||
    strippedForPair;

  return {
    title: spaced || filename,
    subject,
    level,
    examBoard,
    year,
    contentType,
    isSolution,
    pairingKey,
  };
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function normalizeContentRow(row: Record<string, unknown>): AcademicContent {
  return {
    id: String(row.id),
    title: String(row.title ?? 'Untitled'),
    description: String(row.description ?? ''),
    thumbnail_url: row.thumbnail_url ? String(row.thumbnail_url) : null,
    file_url: row.file_url ? String(row.file_url) : null,
    content_type: (row.content_type || 'note') as ContentType,
    subject: String(row.subject ?? ''),
    level: String(row.level ?? ''),
    exam_board: String(row.exam_board ?? ''),
    year: row.year != null ? Number(row.year) : null,
    folder_id: row.folder_id ? String(row.folder_id) : null,
    institution_id: row.institution_id ? String(row.institution_id) : null,
    uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
    uploader_name: String(row.uploader_name ?? 'Staff'),
    file_size_bytes:
      row.file_size_bytes != null ? Number(row.file_size_bytes) : null,
    upload_date: String(row.upload_date ?? new Date().toISOString()),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    views: Number(row.views ?? 0),
    downloads: Number(row.downloads ?? 0),
    solution_file_url: row.solution_file_url ? String(row.solution_file_url) : null,
    solution_title: row.solution_title ? String(row.solution_title) : null,
    solution_file_size_bytes:
      row.solution_file_size_bytes != null
        ? Number(row.solution_file_size_bytes)
        : null,
    extracted_text: row.extracted_text ? String(row.extracted_text) : null,
    extracted_pages: Array.isArray(row.extracted_pages)
      ? (row.extracted_pages as { page: number; text: string }[])
      : null,
    extracted_at: row.extracted_at ? String(row.extracted_at) : null,
  };
}

export async function fetchLibraryFolders(): Promise<{
  data: LibraryFolder[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('library_folders')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as LibraryFolder[], error: null };
}

export async function createLibraryFolder(input: {
  name: string;
  parentId: string | null;
  emoji?: string;
  createdBy?: string | null;
}): Promise<{ data: LibraryFolder | null; error: string | null }> {
  const { data, error } = await supabase
    .from('library_folders')
    .insert({
      name: input.name.trim(),
      parent_id: input.parentId,
      emoji: input.emoji ?? '📁',
      sort_order: Date.now() / 1000,
      created_by: input.createdBy ?? null,
    })
    .select('*')
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as LibraryFolder, error: null };
}

export async function renameLibraryFolder(
  id: string,
  name: string,
  emoji?: string,
): Promise<{ error: string | null }> {
  const patch: Record<string, unknown> = {
    name: name.trim(),
    updated_at: new Date().toISOString(),
  };
  if (emoji !== undefined) patch.emoji = emoji;

  const { data, error } = await supabase
    .from('library_folders')
    .update(patch)
    .eq('id', id)
    .select('id');

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not rename this folder in the database.' };
  }
  return { error: null };
}

export async function moveLibraryFolder(
  id: string,
  newParentId: string | null,
): Promise<{ error: string | null }> {
  if (id === newParentId) return { error: 'Cannot move a folder into itself.' };
  const { data, error } = await supabase
    .from('library_folders')
    .update({ parent_id: newParentId, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not move this folder in the database.' };
  }
  return { error: null };
}

export async function deleteLibraryFolder(
  id: string,
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('library_folders')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not delete this folder in the database.' };
  }
  return { error: null };
}

export async function fetchAcademicContent(limit = 5000): Promise<{
  data: AcademicContent[];
  error: string | null;
}> {
  // Paginate in 1000-row chunks because PostgREST caps single responses at 1000 rows.
  const pageSize = 1000;
  const allRows: AcademicContent[] = [];
  let from = 0;

  while (from < limit) {
    const to = Math.min(from + pageSize - 1, limit - 1);
    const { data, error } = await supabase
      .from('academic_content')
      .select('*')
      .order('upload_date', { ascending: false })
      .range(from, to);

    if (error) return { data: [], error: error.message };
    const batch = (data ?? []).map((row) =>
      normalizeContentRow(row as Record<string, unknown>),
    );
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return { data: allRows, error: null };
}

export async function fetchLibraryData(): Promise<{
  folders: LibraryFolder[];
  content: AcademicContent[];
  error: string | null;
}> {
  const [foldersRes, contentRes] = await Promise.all([
    fetchLibraryFolders(),
    fetchAcademicContent(),
  ]);
  return {
    folders: foldersRes.data,
    content: contentRes.data,
    error: foldersRes.error ?? contentRes.error,
  };
}

export async function uploadStorageFile(
  file: File,
  folderPrefix = 'academic_content',
): Promise<{ url: string | null; error: string | null }> {
  const path = `${folderPrefix}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 7)}_${sanitizeFilename(file.name)}`;

  const { error } = await supabase.storage
    .from(APP_CONTENT_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    });

  if (error) return { url: null, error: error.message };

  const { data } = supabase.storage.from(APP_CONTENT_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, error: null };
}

/**
 * Bounded concurrency runner for fast parallel uploads/batch jobs without
 * saturating browser connection limits (default 4 concurrent workers).
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runners = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    async () => {
      while (nextIndex < items.length) {
        const current = nextIndex++;
        results[current] = await worker(items[current], current);
      }
    },
  );

  await Promise.all(runners);
  return results;
}

export interface CreateContentPayload {
  title: string;
  description: string;
  content_type: ContentType;
  subject: string;
  level: string;
  exam_board: string;
  year: number | null;
  folder_id: string | null;
  institution_id: string | null;
  uploaded_by: string | null;
  uploader_name: string;
  file_url: string | null;
  file_size_bytes: number | null;
  thumbnail_url?: string | null;
  tags: string[];
  solution_file_url?: string | null;
  solution_title?: string | null;
  solution_file_size_bytes?: number | null;
}

function isMissingSolutionColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '');
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('solution_') && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

export async function createAcademicContent(
  payload: CreateContentPayload,
): Promise<{ data: AcademicContent | null; error: string | null }> {
  const baseRow = {
    title: payload.title.trim() || 'Untitled',
    description: payload.description.trim(),
    content_type: payload.content_type,
    subject: payload.subject.trim(),
    level: payload.level.trim(),
    exam_board: payload.exam_board.trim(),
    year: payload.year,
    folder_id: payload.folder_id,
    institution_id: payload.institution_id,
    uploaded_by: payload.uploaded_by,
    uploader_name: payload.uploader_name || 'Staff',
    file_url: payload.file_url,
    file_size_bytes: payload.file_size_bytes,
    thumbnail_url: payload.thumbnail_url ?? null,
    tags: payload.tags,
  };

  let { data, error } = await supabase
    .from('academic_content')
    .insert({
      ...baseRow,
      solution_file_url: payload.solution_file_url ?? null,
      solution_title: payload.solution_title ?? null,
      solution_file_size_bytes: payload.solution_file_size_bytes ?? null,
    })
    .select('*')
    .single();

  if (error && isMissingSolutionColumnError(error)) {
    const retry = await supabase
      .from('academic_content')
      .insert(baseRow)
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { data: null, error: error.message };
  return {
    data: normalizeContentRow(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateAcademicContent(
  id: string,
  patch: Partial<CreateContentPayload>,
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('academic_content')
    .update(patch)
    .eq('id', id)
    .select('id');

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return {
      error:
        'Database permission (RLS) rejected updating this file. Only the uploader, school staff of its institution, or a Super Admin can edit it.',
    };
  }
  return { error: null };
}

export async function moveAcademicContentBatch(
  ids: string[],
  targetFolderId: string | null,
): Promise<{ error: string | null }> {
  if (ids.length === 0) return { error: null };
  const { data, error } = await supabase
    .from('academic_content')
    .update({ folder_id: targetFolderId })
    .in('id', ids)
    .select('id');

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return {
      error:
        'Database permission (RLS) blocked moving the selected item(s).',
    };
  }
  if (data.length < ids.length) {
    return {
      error: `Moved ${data.length} of ${ids.length} item(s). Database permissions blocked the rest.`,
    };
  }
  return { error: null };
}

export async function categorizeAcademicContentBatch(
  ids: string[],
  patch: {
    content_type?: ContentType;
    subject?: string;
    level?: string;
    exam_board?: string;
    year?: number | null;
  },
): Promise<{ error: string | null }> {
  if (ids.length === 0) return { error: null };
  const cleanPatch: Record<string, unknown> = {};
  if (patch.content_type) cleanPatch.content_type = patch.content_type;
  if (patch.subject !== undefined && patch.subject.trim()) {
    cleanPatch.subject = patch.subject.trim();
  }
  if (patch.level !== undefined && patch.level.trim()) {
    cleanPatch.level = patch.level.trim();
  }
  if (patch.exam_board !== undefined && patch.exam_board.trim()) {
    cleanPatch.exam_board = patch.exam_board.trim();
  }
  if (patch.year !== undefined) {
    cleanPatch.year = patch.year;
  }
  if (Object.keys(cleanPatch).length === 0) return { error: null };

  const { data, error } = await supabase
    .from('academic_content')
    .update(cleanPatch)
    .in('id', ids)
    .select('id');

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return {
      error:
        'Database permission (RLS) blocked categorizing the selected item(s).',
    };
  }
  return { error: null };
}

export async function copyAcademicContentBatch(
  sourceItems: AcademicContent[],
  targetFolderId: string | null,
  actor: { id: string | null; name: string },
): Promise<{ data: AcademicContent[]; error: string | null }> {
  if (sourceItems.length === 0) return { data: [], error: null };

  const rows = sourceItems.map((item) => {
    const sameFolder = (item.folder_id ?? null) === targetFolderId;
    const nextTitle = sameFolder
      ? item.title.endsWith('(Copy)')
        ? `${item.title} 2`
        : `${item.title} (Copy)`
      : item.title;

    return {
      title: nextTitle,
      description: item.description,
      content_type: item.content_type,
      subject: item.subject,
      level: item.level,
      exam_board: item.exam_board,
      year: item.year,
      folder_id: targetFolderId,
      institution_id: item.institution_id,
      uploaded_by: actor.id ?? item.uploaded_by,
      uploader_name: actor.name || item.uploader_name,
      file_url: item.file_url,
      file_size_bytes: item.file_size_bytes,
      thumbnail_url: item.thumbnail_url,
      tags: visibleTags(item.tags),
      solution_file_url: item.solution_file_url,
      solution_title: item.solution_title,
      solution_file_size_bytes: item.solution_file_size_bytes,
    };
  });

  let { data, error } = await supabase
    .from('academic_content')
    .insert(rows)
    .select('*');

  if (error && isMissingSolutionColumnError(error)) {
    const stripped = rows.map(
      ({ solution_file_url: _a, solution_title: _b, solution_file_size_bytes: _c, ...rest }) =>
        rest,
    );
    const retry = await supabase
      .from('academic_content')
      .insert(stripped)
      .select('*');
    data = retry.data;
    error = retry.error;
  }

  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((r) => normalizeContentRow(r as Record<string, unknown>)),
    error: null,
  };
}

/**
 * Ordinary Delete (non-destructive Move to Trash): adds `__trashed__` tag while
 * preserving `folder_id` so 1-click Restore returns files to their exact folder.
 * Verifies every row via `.select('id')` so silent RLS rejections are caught.
 */
export async function moveToTrashBatch(
  items: AcademicContent[],
): Promise<{ error: string | null; updatedIds: string[] }> {
  if (items.length === 0) return { error: null, updatedIds: [] };
  const results = await runWithConcurrency(items, 6, async (item) => {
    const nextTags = Array.from(new Set([...(item.tags ?? []), TRASH_TAG]));
    const { data, error } = await supabase
      .from('academic_content')
      .update({ tags: nextTags })
      .eq('id', item.id)
      .select('id');
    if (error) return { id: item.id, ok: false, err: error.message };
    if (!data || data.length === 0) {
      return {
        id: item.id,
        ok: false,
        err: `Permission denied (RLS) moving "${item.title}" to Trash.`,
      };
    }
    return { id: item.id, ok: true, err: null };
  });
  const updatedIds = results.filter((r) => r.ok).map((r) => r.id);
  const firstErr = results.find((r) => r.err)?.err ?? null;
  return { error: firstErr, updatedIds };
}

export async function restoreFromTrashBatch(
  items: AcademicContent[],
): Promise<{ error: string | null; updatedIds: string[] }> {
  if (items.length === 0) return { error: null, updatedIds: [] };
  const results = await runWithConcurrency(items, 6, async (item) => {
    const nextTags = visibleTags(item.tags);
    const { data, error } = await supabase
      .from('academic_content')
      .update({ tags: nextTags })
      .eq('id', item.id)
      .select('id');
    if (error) return { id: item.id, ok: false, err: error.message };
    if (!data || data.length === 0) {
      return {
        id: item.id,
        ok: false,
        err: `Permission denied (RLS) restoring "${item.title}".`,
      };
    }
    return { id: item.id, ok: true, err: null };
  });
  const updatedIds = results.filter((r) => r.ok).map((r) => r.id);
  const firstErr = results.find((r) => r.err)?.err ?? null;
  return { error: firstErr, updatedIds };
}

function extractBucketPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const cleanUrl = url.split('?')[0];
  const markers = [
    `/object/public/${APP_CONTENT_BUCKET}/`,
    `/object/sign/${APP_CONTENT_BUCKET}/`,
    `/object/authenticated/${APP_CONTENT_BUCKET}/`,
  ];
  for (const marker of markers) {
    if (cleanUrl.includes(marker)) {
      const idx = cleanUrl.indexOf(marker) + marker.length;
      try {
        return decodeURIComponent(cleanUrl.slice(idx)) || null;
      } catch {
        return cleanUrl.slice(idx) || null;
      }
    }
  }
  return null;
}

/**
 * Permanent Delete: verifies real DB row deletion via `.select('id')` so silent
 * RLS rejections are NEVER reported as success, reference-checks shared blobs
 * (so deleting a copied record never destroys the original file's blob!), and
 * batch-removes unreferenced storage objects only for rows actually deleted.
 */
export async function deleteAcademicContentBatch(
  ids: string[],
  allKnownItems?: AcademicContent[],
): Promise<{
  error: string | null;
  deletedIds: string[];
  storageWarning?: string | null;
}> {
  if (ids.length === 0) return { error: null, deletedIds: [] };

  // Use '*' so deletion works even when optional solution_file_url column is absent
  const { data: rows, error: fetchErr } = await supabase
    .from('academic_content')
    .select('*')
    .in('id', ids);

  if (fetchErr) return { error: fetchErr.message, deletedIds: [] };

  // Best-effort cleanup of related saves/recent-views before deleting primary rows
  await Promise.allSettled([
    supabase.from('content_saves').delete().in('content_id', ids),
    supabase.from('content_recent_views').delete().in('content_id', ids),
  ]);

  // Delete database rows first AND return deleted IDs so RLS denials are caught!
  const { data: deletedRows, error: delErr } = await supabase
    .from('academic_content')
    .delete()
    .in('id', ids)
    .select('id');

  if (delErr) return { error: delErr.message, deletedIds: [] };

  const deletedIds = (deletedRows ?? []).map((r) => String(r.id));
  const deletedSet = new Set(deletedIds);

  if (deletedIds.length === 0) {
    return {
      error:
        'Database permission (RLS) blocked deleting this item. Only the original uploader, a staff member of its assigned school, or a Super Admin can permanently delete it.',
      deletedIds: [],
    };
  }

  // Collect URLs still referenced by surviving items so copies never break originals
  const stillReferencedUrls = new Set<string>();
  if (allKnownItems) {
    for (const item of allKnownItems) {
      if (deletedSet.has(item.id)) continue;
      if (item.file_url) stillReferencedUrls.add(item.file_url);
      if (item.thumbnail_url) stillReferencedUrls.add(item.thumbnail_url);
      if (item.solution_file_url) stillReferencedUrls.add(item.solution_file_url);
    }
  }

  const candidatePaths = new Set<string>();
  for (const r of (rows ?? []) as Array<Record<string, unknown>>) {
    if (!deletedSet.has(String(r.id))) continue;
    for (const url of [r.file_url, r.thumbnail_url, r.solution_file_url]) {
      if (typeof url === 'string' && url.trim() && !stillReferencedUrls.has(url)) {
        const p = extractBucketPath(url);
        if (p) candidatePaths.add(p);
      }
    }
  }

  // Best-effort single batch storage removal (missing optional solution files never block primary deletion)
  let storageWarning: string | null = null;
  if (candidatePaths.size > 0) {
    const { error: storageErr } = await supabase.storage
      .from(APP_CONTENT_BUCKET)
      .remove(Array.from(candidatePaths));
    if (storageErr) {
      storageWarning = `Database record(s) permanently deleted, but storage cleanup reported: ${storageErr.message}`;
    }
  }

  if (deletedIds.length < ids.length) {
    return {
      error: `Deleted ${deletedIds.length} of ${ids.length} item(s). Database permissions (RLS) prevented deleting the remaining ${ids.length - deletedIds.length}.`,
      deletedIds,
      storageWarning,
    };
  }

  return { error: null, deletedIds, storageWarning };
}

export async function fetchSavedContentIds(userId: string): Promise<Set<string>> {
  const { data } = await supabase
    .from('content_saves')
    .select('content_id')
    .eq('user_id', userId);
  return new Set((data ?? []).map((r) => String(r.content_id)));
}

export async function toggleSaveContent(
  contentId: string,
  userId: string,
  currentlySaved: boolean,
): Promise<{ saved: boolean; error: string | null }> {
  if (currentlySaved) {
    const { error } = await supabase
      .from('content_saves')
      .delete()
      .eq('content_id', contentId)
      .eq('user_id', userId);
    if (error) return { saved: currentlySaved, error: error.message };
    return { saved: false, error: null };
  }
  const { error } = await supabase
    .from('content_saves')
    .insert({ content_id: contentId, user_id: userId });
  if (error) return { saved: currentlySaved, error: error.message };
  return { saved: true, error: null };
}

export async function recordContentView(
  contentId: string,
  userId?: string | null,
): Promise<void> {
  try {
    await supabase.rpc('increment_academic_content_views', { p_id: contentId });
    if (userId) {
      await supabase.from('content_recent_views').upsert(
        {
          content_id: contentId,
          user_id: userId,
          viewed_at: new Date().toISOString(),
        },
        { onConflict: 'content_id,user_id' },
      );
    }
  } catch {
    // best-effort analytics
  }
}

export async function pairSolutionToContent(
  contentId: string,
  solutionFile: File,
  solutionTitle?: string,
): Promise<{ data: AcademicContent | null; url: string | null; error: string | null }> {
  const upload = await uploadStorageFile(solutionFile, 'academic_content/solutions');
  if (upload.error || !upload.url) {
    return {
      data: null,
      url: null,
      error: upload.error ?? 'Solution upload failed',
    };
  }

  const { data, error } = await supabase
    .from('academic_content')
    .update({
      solution_file_url: upload.url,
      solution_title:
        solutionTitle?.trim() || solutionFile.name.replace(/\.[^.]+$/, ''),
      solution_file_size_bytes: solutionFile.size,
    })
    .eq('id', contentId)
    .select('*')
    .single();

  if (error) return { data: null, url: null, error: error.message };
  return {
    data: normalizeContentRow(data as Record<string, unknown>),
    url: upload.url,
    error: null,
  };
}

export async function unpairSolutionFromContent(
  contentId: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('academic_content')
    .update({
      solution_file_url: null,
      solution_title: null,
      solution_file_size_bytes: null,
    })
    .eq('id', contentId);

  return { error: error ? error.message : null };
}

export async function saveExtractedContentText(
  contentId: string,
  extractedText: string,
  extractedPages: { page: number; text: string }[],
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('academic_content')
    .update({
      extracted_text: extractedText,
      extracted_pages: extractedPages,
      extracted_at: new Date().toISOString(),
    })
    .eq('id', contentId);
  return { error: error ? error.message : null };
}

export interface PastQuestionSearchFilters {
  examBoard?: string;
  level?: string;
  subject?: string;
  year?: number | null;
}

export async function searchPastQuestionsInDatabase(
  query: string,
  filters: PastQuestionSearchFilters = {},
): Promise<{ data: AcademicContent[]; error: string | null }> {
  const clean = query.trim();
  let q = supabase
    .from('academic_content')
    .select('*')
    .eq('content_type', 'pastPaper');

  if (filters.examBoard) q = q.eq('exam_board', filters.examBoard);
  if (filters.level) q = q.eq('level', filters.level);
  if (filters.subject) q = q.eq('subject', filters.subject);
  if (filters.year) q = q.eq('year', filters.year);

  if (clean) {
    q = q.ilike('extracted_text', `%${clean}%`);
  }

  const { data, error } = await q.order('year', { ascending: false }).limit(80);
  if (error) {
    let fallbackQ = supabase
      .from('academic_content')
      .select('*')
      .eq('content_type', 'pastPaper');
    if (filters.examBoard) fallbackQ = fallbackQ.eq('exam_board', filters.examBoard);
    if (filters.level) fallbackQ = fallbackQ.eq('level', filters.level);
    if (filters.subject) fallbackQ = fallbackQ.eq('subject', filters.subject);
    if (filters.year) fallbackQ = fallbackQ.eq('year', filters.year);
    const fb = await fallbackQ.order('year', { ascending: false }).limit(200);
    return {
      data: (fb.data ?? [])
        .map((r) => normalizeContentRow(r as Record<string, unknown>))
        .filter((it) => !isTrashedItem(it)),
      error: fb.error ? fb.error.message : null,
    };
  }

  return {
    data: (data ?? [])
      .map((r) => normalizeContentRow(r as Record<string, unknown>))
      .filter((it) => !isTrashedItem(it)),
    error: null,
  };
}
