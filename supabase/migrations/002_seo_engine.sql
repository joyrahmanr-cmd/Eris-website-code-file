-- =====================================================================
-- Erisbd.store — Backward-Compatible Dynamic SEO Engine Migration
-- Safe & idempotent: adds optional SEO fields, updated_at tracking,
-- category/site SEO settings jsonb, and fast SEO lookup indexes.
-- Run in: Supabase Dashboard -> SQL Editor -> Run
-- =====================================================================

-- 1. Optional SEO columns on existing public.products table
alter table public.products
  add column if not exists seo_title text;

alter table public.products
  add column if not exists seo_description text;

alter table public.products
  add column if not exists seo_slug text;

alter table public.products
  add column if not exists image_alt text;

alter table public.products
  add column if not exists canonical_url text;

alter table public.products
  add column if not exists is_indexable boolean not null default true;

alter table public.products
  add column if not exists updated_at timestamptz not null default now();

-- Backfill updated_at from created_at where missing
update public.products
  set updated_at = created_at
  where updated_at is null and created_at is not null;

-- Backfill seo_slug safely if blank (preserves existing custom slugs)
update public.products
  set seo_slug = trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g'))
  where (seo_slug is null or length(trim(seo_slug)) = 0)
    and title is not null
    and length(trim(title)) > 0;

-- Auto-maintain updated_at on product edits (keeps sitemap <lastmod> accurate)
create or replace function public.set_row_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_products_set_updated_at on public.products;
create trigger trg_products_set_updated_at
  before update on public.products
  for each row
  execute function public.set_row_updated_at();

-- 2. Optional site/category SEO metadata jsonb on existing public.store_settings
alter table public.store_settings
  add column if not exists seo_meta jsonb not null default '{}'::jsonb;

-- 3. Optional updated_at check on about_content (already exists in 001_feature_update.sql)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'about_content'
  ) then
    alter table public.about_content
      add column if not exists updated_at timestamptz not null default now();
  end if;
end $$;

-- 4. Indexes for fast sitemap generation, slug lookup & category SEO queries
create index if not exists idx_products_seo_slug
  on public.products (seo_slug)
  where seo_slug is not null and seo_slug <> '';

create index if not exists idx_products_category_indexable
  on public.products (category, is_indexable);

create index if not exists idx_products_updated_at_desc
  on public.products (updated_at desc);

-- Note: Existing RLS policies remain unchanged.
-- Public (anon/authenticated) may SELECT products & store_settings.
-- Only authenticated admins passing public.is_admin() may INSERT/UPDATE/DELETE.
