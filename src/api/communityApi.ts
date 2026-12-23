import { supabase } from '../lib/supabase';
import { BRAND } from '../config/brand';
import { extractDeltaText } from './learningApi';
import { uploadStorageFile } from './libraryApi';
import { markdownToQuillDelta } from '../lib/articleContent';
import type { AcademicContent } from '../types/models';

// ─── Magazine ───────────────────────────────────────────────────────────────

export interface MagazineArticle {
  id: string;
  author_id: string;
  author_name: string;
  author_photo_url: string | null;
  title: string;
  description: string;
  body_text: string;
  body_delta: unknown;
  category: string;
  tags: string[];
  thumbnail_url: string | null;
  featured: boolean;
  read_count: number;
  comment_count: number;
  like_count: number;
  created_at: string;
  updated_at: string;
}

export interface ArticleComment {
  id: string;
  article_id: string;
  author_id: string;
  author_name: string;
  author_photo_url: string | null;
  parent_comment_id: string | null;
  body: string;
  created_at: string;
}

async function resolveAuthorMap(
  authorIds: string[],
): Promise<Map<string, { name: string; photo_url: string | null }>> {
  const unique = Array.from(new Set(authorIds.filter(Boolean)));
  const map = new Map<string, { name: string; photo_url: string | null }>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from('users')
    .select('id, name, photo_url')
    .in('id', unique);

  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    map.set(String(row.id), {
      name: String(row.name ?? `${BRAND.appName} Editorial`),
      photo_url: row.photo_url ? String(row.photo_url) : null,
    });
  }
  return map;
}

function normalizeArticleRow(
  r: Record<string, unknown>,
  authorMap?: Map<string, { name: string; photo_url: string | null }>,
): MagazineArticle {
  const authorId = String(r.author_id ?? '');
  const resolved = authorMap?.get(authorId);
  const deltaText = extractDeltaText(r.body_delta);
  const plainBody = typeof r.body === 'string' && r.body.trim() ? r.body : '';
  return {
    id: String(r.id),
    author_id: authorId,
    author_name: String(r.author_name ?? resolved?.name ?? `${BRAND.appName} Editorial`),
    author_photo_url: r.author_photo_url
      ? String(r.author_photo_url)
      : (resolved?.photo_url ?? null),
    title: String(r.title ?? 'Untitled Article'),
    description: String(r.description ?? ''),
    body_text: deltaText || plainBody || String(r.description ?? ''),
    body_delta: r.body_delta ?? null,
    category: String(r.category ?? 'General'),
    tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
    thumbnail_url: r.thumbnail_url ? String(r.thumbnail_url) : null,
    featured: Boolean(r.featured),
    read_count: Number(r.read_count ?? 0),
    comment_count: Number(r.comment_count ?? 0),
    like_count: Number(r.like_count ?? 0),
    created_at: String(r.created_at ?? ''),
    updated_at: String(r.updated_at ?? r.created_at ?? ''),
  };
}

export async function fetchMagazineArticles(): Promise<{
  data: MagazineArticle[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('magazine_articles')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return { data: [], error: error.message };
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const authorMap = await resolveAuthorMap(rows.map((r) => String(r.author_id ?? '')));
  return {
    data: rows.map((r) => normalizeArticleRow(r, authorMap)),
    error: null,
  };
}

export async function fetchMagazineArticleById(
  articleId: string,
  userId?: string | null,
): Promise<{
  article: MagazineArticle | null;
  liked: boolean;
  bookmarked: boolean;
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('magazine_articles')
    .select('*')
    .eq('id', articleId)
    .maybeSingle();

  if (error) return { article: null, liked: false, bookmarked: false, error: error.message };
  if (!data) return { article: null, liked: false, bookmarked: false, error: 'Article not found.' };

  const row = data as Record<string, unknown>;
  const authorMap = await resolveAuthorMap([String(row.author_id ?? '')]);
  const article = normalizeArticleRow(row, authorMap);

  let liked = false;
  let bookmarked = false;
  if (userId) {
    const [likeRes, bmRes] = await Promise.all([
      supabase
        .from('article_likes')
        .select('article_id')
        .eq('article_id', articleId)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('article_bookmarks')
        .select('article_id')
        .eq('article_id', articleId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    liked = Boolean(likeRes.data);
    bookmarked = Boolean(bmRes.data);
  }

  return { article, liked, bookmarked, error: null };
}

export async function publishMagazineArticle(input: {
  authorId: string;
  authorPhotoUrl?: string | null;
  title: string;
  description: string;
  body: string;
  category: string;
  thumbnailUrl?: string | null;
  tags?: string[];
}): Promise<{ id: string | null; error: string | null }> {
  const cleanTitle = input.title.trim();
  const cleanBody = input.body.trim();
  if (!cleanTitle) return { id: null, error: 'Article title is required.' };
  if (!cleanBody) return { id: null, error: 'Article content is required.' };

  const { data, error } = await supabase
    .from('magazine_articles')
    .insert({
      author_id: input.authorId,
      author_photo_url: input.authorPhotoUrl ?? null,
      title: cleanTitle,
      description: input.description.trim() || cleanBody.replace(/[#>*_`[\]()]/g, '').slice(0, 180),
      body: cleanBody,
      body_delta: markdownToQuillDelta(cleanBody),
      category: input.category.trim() || 'Academic',
      thumbnail_url: input.thumbnailUrl?.trim() || null,
      tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
      published: true,
    })
    .select('id');
  if (error) return { id: null, error: error.message };
  if (!data || data.length === 0) {
    return { id: null, error: 'Permission denied publishing article.' };
  }
  return { id: String(data[0].id), error: null };
}

export async function updateMagazineArticle(
  id: string,
  input: {
    title: string;
    description: string;
    body: string;
    category: string;
    thumbnailUrl?: string | null;
    tags?: string[];
  },
): Promise<{ error: string | null }> {
  const cleanTitle = input.title.trim();
  const cleanBody = input.body.trim();
  if (!cleanTitle) return { error: 'Article title is required.' };
  if (!cleanBody) return { error: 'Article content is required.' };

  const { data, error } = await supabase
    .from('magazine_articles')
    .update({
      title: cleanTitle,
      description: input.description.trim() || cleanBody.replace(/[#>*_`[\]()]/g, '').slice(0, 180),
      body: cleanBody,
      body_delta: markdownToQuillDelta(cleanBody),
      category: input.category.trim() || 'Academic',
      thumbnail_url: input.thumbnailUrl?.trim() || null,
      tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied updating article in the database.' };
  }
  return { error: null };
}

export async function deleteMagazineArticle(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('magazine_articles')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting article.' };
  return { error: null };
}

export async function recordArticleRead(articleId: string, readerId: string): Promise<void> {
  await supabase.rpc('record_article_read', {
    p_article_id: articleId,
    p_reader_id: readerId,
  });
}

export async function fetchArticleComments(articleId: string): Promise<ArticleComment[]> {
  const { data } = await supabase
    .from('article_comments')
    .select('*')
    .eq('article_id', articleId)
    .order('created_at', { ascending: true });
  return (data ?? []).map((c) => ({
    id: String(c.id),
    article_id: String(c.article_id),
    author_id: String(c.author_id),
    author_name: String(c.author_name ?? 'User'),
    author_photo_url: c.author_photo_url ? String(c.author_photo_url) : null,
    parent_comment_id: c.parent_comment_id ? String(c.parent_comment_id) : null,
    body: String(c.body ?? ''),
    created_at: String(c.created_at ?? ''),
  }));
}

export async function postArticleComment(input: {
  articleId: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  parentCommentId?: string | null;
  body: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('post_article_comment', {
    p_article_id: input.articleId,
    p_author_id: input.authorId,
    p_author_name: input.authorName,
    p_author_photo_url: input.authorPhotoUrl,
    p_parent_comment_id: input.parentCommentId ?? null,
    p_body: input.body.trim(),
  });
  if (error) return { error: error.message };
  return { error: null };
}

export async function toggleArticleLike(articleId: string): Promise<{ liked: boolean | null; error: string | null }> {
  const { data, error } = await supabase.rpc('toggle_article_like', { p_article_id: articleId });
  if (error) return { liked: null, error: error.message };
  return { liked: Boolean(data), error: null };
}

export async function toggleArticleBookmark(articleId: string): Promise<{ bookmarked: boolean | null; error: string | null }> {
  const { data, error } = await supabase.rpc('toggle_article_bookmark', { p_article_id: articleId });
  if (error) return { bookmarked: null, error: error.message };
  return { bookmarked: Boolean(data), error: null };
}

// ─── Clubs ──────────────────────────────────────────────────────────────────

export interface ClubRecord {
  id: string;
  name: string;
  emoji: string;
  description: string;
  category: string;
  member_count: number;
  requires_approval: boolean;
  institution_id: string | null;
}

export interface ClubPostRecord {
  id: string;
  club_id: string;
  author_id: string;
  author_name: string;
  author_photo_url: string | null;
  title: string | null;
  body: string;
  like_count: number;
  comment_count: number;
  created_at: string;
}

export async function fetchClubs(userId?: string | null): Promise<{
  clubs: ClubRecord[];
  joinedIds: Set<string>;
  error: string | null;
}> {
  const [clubsRes, memRes] = await Promise.all([
    supabase.from('clubs').select('*').order('member_count', { ascending: false }).limit(100),
    userId
      ? supabase.from('club_members').select('club_id').eq('user_id', userId)
      : Promise.resolve({ data: [] }),
  ]);
  if (clubsRes.error) {
    return { clubs: [], joinedIds: new Set(), error: clubsRes.error.message };
  }
  const clubs: ClubRecord[] = (clubsRes.data ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name ?? 'Club'),
    emoji: String(c.emoji ?? '🎓'),
    description: String(c.description ?? ''),
    category: String(c.category ?? 'Academic'),
    member_count: Number(c.member_count ?? 0),
    requires_approval: Boolean(c.requires_approval),
    institution_id: c.institution_id ? String(c.institution_id) : null,
  }));
  const joinedIds = new Set(
    ((memRes.data ?? []) as Array<{ club_id: string }>).map((m) => String(m.club_id)),
  );
  return { clubs, joinedIds, error: null };
}

export async function createClub(input: {
  name: string;
  emoji: string;
  category: string;
  description: string;
  institutionId: string | null;
  creatorName: string;
  creatorPhoto: string | null;
}): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('clubs')
    .insert({
      name: input.name.trim(),
      emoji: input.emoji.trim() || '🎓',
      category: input.category.trim() || 'Academic',
      description: input.description.trim(),
      institution_id: input.institutionId,
      requires_approval: false,
    })
    .select('id')
    .single();
  if (error || !data) return { error: error?.message ?? 'Could not create club.' };
  await supabase.rpc('join_club', {
    p_club_id: data.id,
    p_name: input.creatorName,
    p_photo_url: input.creatorPhoto,
  });
  return { error: null };
}

export async function joinClubRpc(clubId: string, name: string, photoUrl: string | null): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('join_club', {
    p_club_id: clubId,
    p_name: name,
    p_photo_url: photoUrl,
  });
  return { error: error ? error.message : null };
}

export async function leaveClubRpc(clubId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('leave_club', { p_club_id: clubId });
  return { error: error ? error.message : null };
}

export async function fetchClubPosts(clubId: string): Promise<ClubPostRecord[]> {
  const { data } = await supabase
    .from('club_posts')
    .select('*')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []).map((p) => ({
    id: String(p.id),
    club_id: String(p.club_id),
    author_id: String(p.author_id),
    author_name: String(p.author_name ?? 'Member'),
    author_photo_url: p.author_photo_url ? String(p.author_photo_url) : null,
    title: p.title ? String(p.title) : null,
    body: String(p.body ?? ''),
    like_count: Number(p.like_count ?? 0),
    comment_count: Number(p.comment_count ?? 0),
    created_at: String(p.created_at ?? ''),
  }));
}

export async function createClubPost(input: {
  clubId: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  title?: string;
  body: string;
}): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('club_posts')
    .insert({
      club_id: input.clubId,
      author_id: input.authorId,
      author_name: input.authorName,
      author_photo_url: input.authorPhotoUrl,
      title: input.title?.trim() || null,
      body: input.body.trim(),
      is_announcement: false,
    })
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied creating post.' };
  return { error: null };
}

export interface ClubMemberRecord {
  club_id: string;
  user_id: string;
  name: string;
  photo_url: string | null;
  role: string;
  joined_at: string;
}

export interface ClubDiscussionRecord {
  id: string;
  club_id: string;
  author_id: string | null;
  author_name: string;
  author_photo_url: string | null;
  title: string;
  body: string;
  reply_count: number;
  created_at: string;
}

export interface ClubDiscussionReplyRecord {
  id: string;
  discussion_id: string;
  author_id: string | null;
  author_name: string;
  author_photo_url: string | null;
  body: string;
  created_at: string;
}

export interface ClubMessageRecord {
  id: string;
  club_id: string;
  sender_id: string;
  sender_name: string;
  sender_photo_url: string | null;
  body: string;
  image_url: string | null;
  video_url: string | null;
  file_url: string | null;
  file_name: string | null;
  created_at: string;
  pending?: boolean;
  failed?: boolean;
}

export interface ClubResourceRecord {
  id: string;
  club_id: string;
  title: string;
  description: string;
  url: string;
  is_file: boolean;
  uploader_name: string;
  created_at: string;
}

export interface ClubEventRecord {
  id: string;
  club_id: string;
  title: string;
  description: string;
  start_at: string;
  location: string;
  creator_name: string;
  rsvp_count: number;
}

export async function fetchClubById(clubId: string): Promise<ClubRecord | null> {
  const { data } = await supabase
    .from('clubs')
    .select('*')
    .eq('id', clubId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    name: String(data.name ?? 'Study Group'),
    description: String(data.description ?? ''),
    category: String(data.category ?? 'General'),
    emoji: String(data.emoji ?? '🎓'),
    member_count: Number(data.member_count ?? 1),
    requires_approval: Boolean(data.requires_approval),
    institution_id: data.institution_id ? String(data.institution_id) : null,
  };
}

export async function fetchClubMembers(clubId: string): Promise<ClubMemberRecord[]> {
  const { data } = await supabase
    .from('club_members')
    .select('*')
    .eq('club_id', clubId)
    .order('joined_at', { ascending: true })
    .limit(200);
  return (data ?? []).map((m) => ({
    club_id: String(m.club_id),
    user_id: String(m.user_id),
    name: String(m.name ?? 'Member'),
    photo_url: m.photo_url ? String(m.photo_url) : null,
    role: String(m.role ?? 'member'),
    joined_at: String(m.joined_at ?? ''),
  }));
}

export async function fetchClubDiscussions(clubId: string): Promise<ClubDiscussionRecord[]> {
  const { data } = await supabase
    .from('club_discussions')
    .select('*')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []).map((d) => ({
    id: String(d.id),
    club_id: String(d.club_id),
    author_id: d.author_id ? String(d.author_id) : null,
    author_name: String(d.author_name ?? 'Member'),
    author_photo_url: d.author_photo_url ? String(d.author_photo_url) : null,
    title: String(d.title ?? ''),
    body: String(d.body ?? ''),
    reply_count: Number(d.reply_count ?? 0),
    created_at: String(d.created_at ?? ''),
  }));
}

export async function createClubDiscussion(input: {
  clubId: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  title: string;
  body: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.from('club_discussions').insert({
    club_id: input.clubId,
    author_id: input.authorId,
    author_name: input.authorName,
    author_photo_url: input.authorPhotoUrl,
    title: input.title.trim(),
    body: input.body.trim(),
  });
  return { error: error ? error.message : null };
}

export async function fetchClubDiscussionReplies(
  discussionId: string,
): Promise<ClubDiscussionReplyRecord[]> {
  const { data } = await supabase
    .from('club_discussion_replies')
    .select('*')
    .eq('discussion_id', discussionId)
    .order('created_at', { ascending: true })
    .limit(150);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    discussion_id: String(r.discussion_id),
    author_id: r.author_id ? String(r.author_id) : null,
    author_name: String(r.author_name ?? 'Member'),
    author_photo_url: r.author_photo_url ? String(r.author_photo_url) : null,
    body: String(r.body ?? ''),
    created_at: String(r.created_at ?? ''),
  }));
}

export async function addClubDiscussionReply(input: {
  discussionId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  isStaff: boolean;
  body: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('add_club_discussion_reply', {
    p_discussion_id: input.discussionId,
    p_author_name: input.authorName,
    p_author_photo_url: input.authorPhotoUrl,
    p_author_is_staff: input.isStaff,
    p_body: input.body.trim(),
  });
  return { error: error ? error.message : null };
}

export async function fetchClubMessages(clubId: string): Promise<ClubMessageRecord[]> {
  const { data } = await supabase
    .from('club_messages')
    .select('*')
    .eq('club_id', clubId)
    .eq('deleted', false)
    .order('created_at', { ascending: true })
    .limit(150);
  return (data ?? []).map((m) => ({
    id: String(m.id),
    club_id: String(m.club_id),
    sender_id: String(m.sender_id ?? ''),
    sender_name: String(m.sender_name ?? 'Member'),
    sender_photo_url: m.sender_photo_url ? String(m.sender_photo_url) : null,
    body: String(m.body ?? ''),
    image_url: m.image_url ? String(m.image_url) : null,
    video_url: m.video_url ? String(m.video_url) : null,
    file_url: m.file_url ? String(m.file_url) : null,
    file_name: m.file_name ? String(m.file_name) : null,
    created_at: String(m.created_at ?? ''),
  }));
}

export async function sendClubMessage(input: {
  clubId: string;
  senderId: string;
  senderName: string;
  senderPhotoUrl: string | null;
  body: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.from('club_messages').insert({
    club_id: input.clubId,
    sender_id: input.senderId,
    sender_name: input.senderName,
    sender_photo_url: input.senderPhotoUrl,
    body: input.body.trim(),
    image_url: input.imageUrl ?? null,
    video_url: input.videoUrl ?? null,
    file_url: input.fileUrl ?? null,
    file_name: input.fileName ?? null,
  });
  return { error: error ? error.message : null };
}

export async function fetchClubResources(clubId: string): Promise<ClubResourceRecord[]> {
  const { data } = await supabase
    .from('club_resources')
    .select('*')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(100);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    club_id: String(r.club_id),
    title: String(r.title ?? ''),
    description: String(r.description ?? ''),
    url: String(r.url ?? ''),
    is_file: Boolean(r.is_file),
    uploader_name: String(r.uploader_name ?? 'Member'),
    created_at: String(r.created_at ?? ''),
  }));
}

export async function createClubResource(input: {
  clubId: string;
  title: string;
  description: string;
  file?: File | null;
  url?: string;
  uploaderId: string;
  uploaderName: string;
  uploaderPhotoUrl: string | null;
}): Promise<{ error: string | null }> {
  let finalUrl = input.url?.trim() || '';
  let isFile = false;
  if (input.file) {
    const up = await uploadStorageFile(input.file, `clubs/${input.clubId}`);
    if (up.error || !up.url) return { error: up.error ?? 'Resource upload failed.' };
    finalUrl = up.url;
    isFile = true;
  }
  if (!finalUrl) return { error: 'Provide a file or link URL.' };
  const { error } = await supabase.from('club_resources').insert({
    club_id: input.clubId,
    title: input.title.trim() || input.file?.name || 'Resource',
    description: input.description.trim() || null,
    url: finalUrl,
    is_file: isFile,
    uploader_id: input.uploaderId,
    uploader_name: input.uploaderName,
    uploader_photo_url: input.uploaderPhotoUrl,
  });
  return { error: error ? error.message : null };
}

export async function fetchClubEvents(clubId: string): Promise<ClubEventRecord[]> {
  const { data } = await supabase
    .from('club_events')
    .select('*')
    .eq('club_id', clubId)
    .order('start_at', { ascending: true })
    .limit(60);
  return (data ?? []).map((e) => ({
    id: String(e.id),
    club_id: String(e.club_id),
    title: String(e.title ?? ''),
    description: String(e.description ?? ''),
    start_at: String(e.start_at ?? ''),
    location: String(e.location ?? ''),
    creator_name: String(e.creator_name ?? 'Coordinator'),
    rsvp_count: Number(e.rsvp_count ?? 0),
  }));
}

export async function createClubEvent(input: {
  clubId: string;
  title: string;
  description: string;
  startAt: string;
  location: string;
  creatorId: string;
  creatorName: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.from('club_events').insert({
    club_id: input.clubId,
    title: input.title.trim(),
    description: input.description.trim() || null,
    start_at: input.startAt,
    location: input.location.trim() || null,
    creator_id: input.creatorId,
    creator_name: input.creatorName,
  });
  return { error: error ? error.message : null };
}

export async function toggleClubEventRsvp(
  eventId: string,
  going: boolean,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('toggle_club_event_rsvp', {
    p_event_id: eventId,
    p_going: going,
  });
  return { error: error ? error.message : null };
}

// ─── Direct Messaging ───────────────────────────────────────────────────────

export interface ConversationRecord {
  id: string;
  participant_ids: string[];
  participant_names: Record<string, string>;
  participant_photos: Record<string, string | null>;
  last_message_text: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  unread_count: Record<string, number>;
  status: 'accepted' | 'pending' | 'declined';
  requested_by: string | null;
  is_group: boolean;
  title: string | null;
  active_at: Record<string, string>;
  typing_at: Record<string, string>;
}

export interface DirectMessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  deleted: boolean;
  sent_at: string;
  image_url: string | null;
  video_url: string | null;
  file_url: string | null;
  file_name: string | null;
  client_message_id: string | null;
  reply_to_id: string | null;
  reply_preview: { sender_name?: string; text?: string } | null;
  reactions: Record<string, string[]>;
  read_by: string[];
  pending?: boolean;
  failed?: boolean;
}

export interface PublicUserHit {
  id: string;
  name: string;
  photo_url: string | null;
  role: string;
}

export async function fetchConversations(userId: string): Promise<{
  data: ConversationRecord[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .contains('participant_ids', [userId])
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .limit(60);

  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((c) => ({
      id: String(c.id),
      participant_ids: Array.isArray(c.participant_ids) ? c.participant_ids.map(String) : [],
      participant_names: (c.participant_names ?? {}) as Record<string, string>,
      participant_photos: (c.participant_photos ?? {}) as Record<string, string | null>,
      last_message_text: c.last_message_text ? String(c.last_message_text) : null,
      last_message_at: c.last_message_at ? String(c.last_message_at) : null,
      last_message_sender_id: c.last_message_sender_id ? String(c.last_message_sender_id) : null,
      unread_count: (c.unread_count ?? {}) as Record<string, number>,
      status: (c.status || 'accepted') as ConversationRecord['status'],
      requested_by: c.requested_by ? String(c.requested_by) : null,
      is_group: Boolean(c.is_group),
      title: c.title ? String(c.title) : null,
      active_at: (c.active_at ?? {}) as Record<string, string>,
      typing_at: (c.typing_at ?? {}) as Record<string, string>,
    })),
    error: null,
  };
}

export async function fetchDirectMessages(conversationId: string): Promise<DirectMessageRecord[]> {
  const { data } = await supabase
    .from('direct_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('sent_at', { ascending: true })
    .limit(150);

  return (data ?? []).map((m) => ({
    id: String(m.id),
    conversation_id: String(m.conversation_id),
    sender_id: String(m.sender_id),
    sender_name: String(m.sender_name ?? 'User'),
    body: String(m.body ?? ''),
    deleted: Boolean(m.deleted),
    sent_at: String(m.sent_at ?? ''),
    image_url: m.image_url ? String(m.image_url) : null,
    video_url: m.video_url ? String(m.video_url) : null,
    file_url: m.file_url ? String(m.file_url) : null,
    file_name: m.file_name ? String(m.file_name) : null,
    client_message_id: m.client_message_id ? String(m.client_message_id) : null,
    reply_to_id: m.reply_to_id ? String(m.reply_to_id) : null,
    reply_preview: (m.reply_preview ?? null) as { sender_name?: string; text?: string } | null,
    reactions: (m.reactions ?? {}) as Record<string, string[]>,
    read_by: Array.isArray(m.read_by) ? m.read_by.map(String) : [],
  }));
}

export async function uploadChatAttachment(
  conversationId: string,
  file: File,
): Promise<{ url: string | null; kind: 'image' | 'video' | 'file'; error: string | null }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  const kind: 'image' | 'video' | 'file' = isImage ? 'image' : isVideo ? 'video' : 'file';
  const folder = isImage || isVideo ? 'chat_media' : 'chat_files';
  const path = `${folder}/${conversationId}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage
    .from('app-content')
    .upload(path, file, { upsert: true });
  if (error) return { url: null, kind, error: error.message };
  const { data } = supabase.storage.from('app-content').getPublicUrl(path);
  return { url: data.publicUrl, kind, error: null };
}

export async function sendDirectMessage(input: {
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  clientMessageId?: string | null;
  replyToId?: string | null;
  replyPreview?: { sender_name?: string; text?: string } | null;
}): Promise<{ error: string | null }> {
  const cleanBody = input.body.trim();
  const preview =
    cleanBody.slice(0, 120) ||
    (input.imageUrl
      ? '📷 Photo'
      : input.videoUrl
        ? '🎥 Video'
        : input.fileName
          ? `📎 ${input.fileName}`
          : '');
  const { error: rpcErr } = await supabase.rpc('send_chat_message_v2', {
    p_conversation_id: input.conversationId,
    p_sender_id: input.senderId,
    p_sender_name: input.senderName,
    p_body: cleanBody,
    p_image_url: input.imageUrl ?? null,
    p_video_url: input.videoUrl ?? null,
    p_file_url: input.fileUrl ?? null,
    p_file_name: input.fileName ?? null,
    p_shared_type: null,
    p_shared_id: null,
    p_shared_title: null,
    p_shared_subtitle: null,
    p_shared_thumbnail_url: null,
    p_preview: preview,
    p_recipient_id: null,
  });
  if (!rpcErr) return { error: null };

  // Fallback direct insert if RPC signature differs
  const { error: insErr } = await supabase.from('direct_messages').insert({
    conversation_id: input.conversationId,
    sender_id: input.senderId,
    sender_name: input.senderName,
    body: cleanBody,
    image_url: input.imageUrl ?? null,
    video_url: input.videoUrl ?? null,
    file_url: input.fileUrl ?? null,
    file_name: input.fileName ?? null,
    client_message_id: input.clientMessageId ?? null,
    reply_to_id: input.replyToId ?? null,
    reply_preview: input.replyPreview ?? null,
  });
  return { error: insErr ? insErr.message : null };
}

export async function deleteDirectMessage(messageId: string): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('direct_messages')
    .update({ deleted: true, body: '' })
    .eq('id', messageId);
  return { error: error ? error.message : null };
}

export async function toggleDirectMessageReaction(
  messageId: string,
  emoji: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('toggle_message_reaction', {
    p_message_id: messageId,
    p_emoji: emoji,
  });
  return { error: error ? error.message : null };
}

export async function pingConversationActive(
  conversationId: string,
  userId: string,
): Promise<void> {
  try {
    const { data } = await supabase
      .from('conversations')
      .select('active_at')
      .eq('id', conversationId)
      .maybeSingle();
    const active = { ...((data?.active_at ?? {}) as Record<string, string>) };
    active[userId] = new Date().toISOString();
    await supabase
      .from('conversations')
      .update({ active_at: active })
      .eq('id', conversationId);
  } catch {
    // best-effort presence heartbeat
  }
}

export async function searchPeople(query: string): Promise<PublicUserHit[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await supabase.rpc('search_users_public', {
    p_query: q,
    p_limit: 20,
  });
  if (!error && Array.isArray(data)) {
    return data.map((u: Record<string, unknown>) => ({
      id: String(u.id),
      name: String(u.name ?? 'User'),
      photo_url: u.photo_url ? String(u.photo_url) : null,
      role: String(u.role ?? 'student'),
    }));
  }
  const { data: fallback } = await supabase
    .from('users')
    .select('id, name, photo_url, role')
    .ilike('name', `%${q}%`)
    .limit(20);
  return (fallback ?? []).map((u) => ({
    id: String(u.id),
    name: String(u.name ?? 'User'),
    photo_url: u.photo_url ? String(u.photo_url) : null,
    role: String(u.role ?? 'student'),
  }));
}

export async function acceptConversationRequest(
  conversationId: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('accept_conversation_request', {
    p_conversation_id: conversationId,
  });
  return { error: error ? error.message : null };
}

export async function declineConversationRequest(
  conversationId: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('decline_conversation_request', {
    p_conversation_id: conversationId,
  });
  return { error: error ? error.message : null };
}

export async function startDirectConversation(input: {
  myId: string;
  myName: string;
  myPhoto: string | null;
  other: PublicUserHit;
}): Promise<{ conversationId: string | null; error: string | null }> {
  // Check existing conversation between these 2 users
  const { data: existing } = await supabase
    .from('conversations')
    .select('id, participant_ids')
    .contains('participant_ids', [input.myId, input.other.id])
    .limit(5);

  const exact = (existing ?? []).find(
    (c) => Array.isArray(c.participant_ids) && c.participant_ids.length === 2,
  );
  if (exact) return { conversationId: String(exact.id), error: null };

  // Try canonical RPC signature (p_other), then legacy signature (p_other_user_id)
  const { data: rpcId, error: rpcErr } = await supabase.rpc('get_or_create_direct_conversation', {
    p_other: input.other.id,
  });
  if (!rpcErr && rpcId) {
    return { conversationId: String(rpcId), error: null };
  }

  const { data: rpcId2, error: rpcErr2 } = await supabase.rpc('get_or_create_direct_conversation', {
    p_other_user_id: input.other.id,
  });
  if (!rpcErr2 && rpcId2) {
    return { conversationId: String(rpcId2), error: null };
  }

  // Direct insert fallback
  const { data: inserted, error } = await supabase
    .from('conversations')
    .insert({
      participant_ids: [input.myId, input.other.id],
      participant_names: {
        [input.myId]: input.myName,
        [input.other.id]: input.other.name,
      },
      participant_photos: {
        [input.myId]: input.myPhoto,
        [input.other.id]: input.other.photo_url,
      },
      unread_count: { [input.myId]: 0, [input.other.id]: 0 },
      status: 'pending',
      requested_by: input.myId,
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return {
      conversationId: null,
      error: error?.message ?? rpcErr?.message ?? 'Could not start conversation.',
    };
  }
  return { conversationId: String(inserted.id), error: null };
}

// ─── Bookmarks ──────────────────────────────────────────────────────────────

export async function fetchAllBookmarks(userId: string): Promise<{
  libraryItems: AcademicContent[];
  articles: MagazineArticle[];
  courses: Array<{ id: string; title: string; level: string; category: string }>;
}> {
  const [savesRes, artBmRes, courseLrRes] = await Promise.all([
    supabase.from('content_saves').select('content_id').eq('user_id', userId),
    supabase.from('article_bookmarks').select('article_id').eq('user_id', userId),
    supabase.from('course_learners').select('course_id').eq('user_id', userId),
  ]);

  const contentIds = (savesRes.data ?? []).map((r) => String(r.content_id));
  const articleIds = (artBmRes.data ?? []).map((r) => String(r.article_id));
  const courseIds = (courseLrRes.data ?? []).map((r) => String(r.course_id));

  const [libData, artData, crsData] = await Promise.all([
    contentIds.length > 0
      ? supabase.from('academic_content').select('*').in('id', contentIds)
      : Promise.resolve({ data: [] }),
    articleIds.length > 0
      ? supabase.from('magazine_articles').select('*').in('id', articleIds)
      : Promise.resolve({ data: [] }),
    courseIds.length > 0
      ? supabase.from('courses').select('id, title, level, category').in('id', courseIds)
      : Promise.resolve({ data: [] }),
  ]);

  const libraryItems: AcademicContent[] = ((libData.data ?? []) as Array<Record<string, unknown>>).map(
    (r) => ({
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
    }),
  );

  const articles: MagazineArticle[] = ((artData.data ?? []) as Array<Record<string, unknown>>).map(
    (r) => normalizeArticleRow(r),
  );

  const courses = ((crsData.data ?? []) as Array<Record<string, unknown>>).map((c) => ({
    id: String(c.id),
    title: String(c.title ?? ''),
    level: String(c.level ?? ''),
    category: String(c.category ?? ''),
  }));

  return { libraryItems, articles, courses };
}

// ─── Personal Study Planner (`personal_study_slots`) ────────────────────────

export interface PersonalStudySlot {
  id: string;
  user_id: string;
  day_of_week: number; // 1=Mon..7=Sun
  start_time: string;
  end_time: string;
  activity: string;
  subject: string | null;
}

export async function fetchPersonalStudySlots(userId: string): Promise<{
  data: PersonalStudySlot[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('personal_study_slots')
    .select('*')
    .eq('user_id', userId)
    .order('day_of_week', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((r) => ({
      id: String(r.id),
      user_id: String(r.user_id),
      day_of_week: Number(r.day_of_week ?? 1),
      start_time: String(r.start_time ?? '08:00'),
      end_time: String(r.end_time ?? '09:00'),
      activity: String(r.activity ?? ''),
      subject: r.subject ? String(r.subject) : null,
    })),
    error: null,
  };
}

export async function createPersonalStudySlot(input: {
  userId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  activity: string;
  subject?: string;
}): Promise<{ data: PersonalStudySlot | null; error: string | null }> {
  const { data, error } = await supabase
    .from('personal_study_slots')
    .insert({
      user_id: input.userId,
      day_of_week: input.dayOfWeek,
      start_time: input.startTime,
      end_time: input.endTime,
      activity: input.activity.trim(),
      subject: input.subject?.trim() || null,
    })
    .select('*')
    .single();
  if (error || !data) {
    return { data: null, error: error?.message ?? 'Failed to save study block.' };
  }
  return {
    data: {
      id: String(data.id),
      user_id: String(data.user_id),
      day_of_week: Number(data.day_of_week),
      start_time: String(data.start_time),
      end_time: String(data.end_time),
      activity: String(data.activity),
      subject: data.subject ? String(data.subject) : null,
    },
    error: null,
  };
}

export async function updatePersonalStudySlot(
  id: string,
  patch: {
    day_of_week: number;
    start_time: string;
    end_time: string;
    activity: string;
    subject: string | null;
  },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('personal_study_slots')
    .update(patch)
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating study block.' };
  return { error: null };
}

export async function deletePersonalStudySlot(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('personal_study_slots')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting study block.' };
  return { error: null };
}

// ─── Real Academia Dictionary (10,009 entries from public/data/academia_dictionary.json) ─

export interface DictionaryWord {
  word: string;
  partOfSpeech: string;
  definition: string;
  difficulty: string;
  syllableCount?: number;
  explanation?: string;
}

let cachedDictionary: DictionaryWord[] | null = null;
let dictionaryPromise: Promise<DictionaryWord[]> | null = null;

export async function loadAcademiaDictionary(): Promise<DictionaryWord[]> {
  if (cachedDictionary) return cachedDictionary;
  if (!dictionaryPromise) {
    dictionaryPromise = fetch('/data/academia_dictionary.json')
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load Academia Dictionary (HTTP ${r.status})`);
        return r.json() as Promise<DictionaryWord[]>;
      })
      .then((rows) => {
        cachedDictionary = Array.isArray(rows) ? rows : [];
        return cachedDictionary;
      });
  }
  return dictionaryPromise;
}
