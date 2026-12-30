-- 1. Shared Past-Questions Full-Text Index on academic_content (used by both Web & Mobile)
alter table if exists public.academic_content
  add column if not exists extracted_text text not null default '',
  add column if not exists extracted_pages jsonb not null default '[]'::jsonb,
  add column if not exists extracted_at timestamptz;

create index if not exists idx_academic_content_extracted_fts
  on public.academic_content
  using gin (to_tsvector('english', coalesce(extracted_text, '')));

-- 2. Threaded Magazine Comment Replies (parent_comment_id)
alter table if exists public.article_comments
  add column if not exists parent_comment_id uuid references public.article_comments(id) on delete cascade;

create index if not exists idx_article_comments_article_parent
  on public.article_comments (article_id, parent_comment_id, created_at asc);

-- 3. Author-Only Article Editing RLS on magazine_articles
-- Authors can edit ONLY their own articles; Super Admin keeps moderation (delete) only.
do $$
begin
  if to_regclass('public.magazine_articles') is not null then
    alter table public.magazine_articles enable row level security;

    drop policy if exists "magazine_articles_update_author" on public.magazine_articles;
    drop policy if exists "magazine_articles_update_policy" on public.magazine_articles;
    drop policy if exists "magazine_articles_update" on public.magazine_articles;

    create policy "magazine_articles_update_author"
      on public.magazine_articles
      for update
      using (author_id = auth.uid())
      with check (author_id = auth.uid());
  end if;
end $$;

NOTIFY pgrst, 'reload schema';
