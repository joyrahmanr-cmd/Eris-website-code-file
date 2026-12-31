-- =====================================================================
-- Erisbd.store — Supabase Database, RLS Security & Storage Setup
-- Run this entire script ONCE in: Supabase Dashboard -> SQL Editor -> Run
-- =====================================================================

-- 1. Admin allowlist (only listed emails can manage products, orders & images)
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

insert into public.admin_users (email)
values ('joyrahmanr@gmail.com')
on conflict (email) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

drop policy if exists "Admin reads own allowlist row" on public.admin_users;
create policy "Admin reads own allowlist row"
  on public.admin_users
  for select
  to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 2. Products table
create table if not exists public.products (
  id text primary key,
  sku text not null,
  title text not null,
  subtitle text not null default '',
  category text not null,
  price numeric(12, 2) not null check (price >= 0),
  compare_at_price numeric(12, 2),
  stock integer not null default 0 check (stock >= 0),
  origin text not null default 'Sylhet 3100, Bangladesh',
  fabric text not null default '',
  description text not null default '',
  size_guide_note text,
  care_instructions jsonb not null default '[]'::jsonb,
  highlights jsonb not null default '[]'::jsonb,
  specs jsonb not null default '[]'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  color_options jsonb not null default '[]'::jsonb,
  images jsonb not null default '[]'::jsonb,
  featured boolean not null default false,
  tag text,
  created_at timestamptz not null default now()
);

alter table public.products
  add column if not exists color_options jsonb not null default '[]'::jsonb;

alter table public.products enable row level security;

drop policy if exists "Public can view products" on public.products;
create policy "Public can view products"
  on public.products for select
  to anon, authenticated
  using (true);

drop policy if exists "Admin can insert products" on public.products;
create policy "Admin can insert products"
  on public.products for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admin can update products" on public.products;
create policy "Admin can update products"
  on public.products for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin can delete products" on public.products;
create policy "Admin can delete products"
  on public.products for delete
  to authenticated
  using (public.is_admin());

-- 3. Orders table
create table if not exists public.orders (
  id text primary key,
  customer_name text not null,
  phone text not null,
  division text not null default '',
  district text not null default '',
  address text not null default '',
  delivery_zone text not null default 'Outside Dhaka',
  payment_method text not null default 'Cash on Delivery',
  trx_id text,
  note text,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  coupon_code text,
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  total numeric(12, 2) not null default 0 check (total >= 0),
  status text not null default 'Pending'
    check (status in ('Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  notification_status jsonb,
  courier_name text,
  tracking_code text,
  created_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists courier_name text;

alter table public.orders
  add column if not exists tracking_code text;

alter table public.orders enable row level security;

drop policy if exists "Anyone can place a new pending order" on public.orders;
create policy "Anyone can place a new pending order"
  on public.orders for insert
  to anon, authenticated
  with check (
    status = 'Pending'
    and length(trim(customer_name)) > 0
    and length(trim(phone)) > 0
    and total >= 0
  );

drop policy if exists "Admin can view all orders" on public.orders;
create policy "Admin can view all orders"
  on public.orders for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admin can update orders" on public.orders;
create policy "Admin can update orders"
  on public.orders for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin can delete orders" on public.orders;
create policy "Admin can delete orders"
  on public.orders for delete
  to authenticated
  using (public.is_admin());

-- Safe public order tracker RPC (returns status/items without exposing full customer PII)
create or replace function public.track_order(p_query text)
returns table (
  id text,
  status text,
  delivery_zone text,
  division text,
  district text,
  payment_method text,
  items jsonb,
  subtotal numeric,
  discount numeric,
  delivery_fee numeric,
  total numeric,
  courier_name text,
  tracking_code text,
  created_at timestamptz,
  customer_first_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id,
    o.status,
    o.delivery_zone,
    o.division,
    o.district,
    o.payment_method,
    o.items,
    o.subtotal,
    o.discount,
    o.delivery_fee,
    o.total,
    o.courier_name,
    o.tracking_code,
    o.created_at,
    split_part(trim(o.customer_name), ' ', 1) as customer_first_name
  from public.orders o
  where
    length(trim(p_query)) >= 4
    and (
      upper(o.id) = upper(trim(p_query))
      or regexp_replace(o.phone, '\D', '', 'g') = regexp_replace(trim(p_query), '\D', '', 'g')
    )
  order by o.created_at desc
  limit 10;
$$;

grant execute on function public.track_order(text) to anon, authenticated;

-- 4. Coupons table
create table if not exists public.coupons (
  id text primary key,
  code text not null unique,
  type text not null check (type in ('percent', 'fixed')),
  value numeric(12, 2) not null check (value > 0),
  min_subtotal numeric(12, 2) not null default 0 check (min_subtotal >= 0),
  active boolean not null default true,
  description text not null default ''
);

alter table public.coupons enable row level security;

drop policy if exists "Public can view active coupons" on public.coupons;
create policy "Public can view active coupons"
  on public.coupons for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "Admin manages coupons" on public.coupons;
create policy "Admin manages coupons"
  on public.coupons for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Product Reviews table
create table if not exists public.reviews (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  author text not null,
  city text not null default '',
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

drop policy if exists "Public can view reviews" on public.reviews;
create policy "Public can view reviews"
  on public.reviews for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can submit reviews" on public.reviews;
create policy "Public can submit reviews"
  on public.reviews for insert
  to anon, authenticated
  with check (
    rating between 1 and 5
    and length(trim(author)) > 0
    and length(trim(comment)) > 0
  );

drop policy if exists "Admin can manage reviews" on public.reviews;
create policy "Admin can manage reviews"
  on public.reviews for delete
  to authenticated
  using (public.is_admin());

-- 6. Store Settings table (single row id = 1; never stores admin passwords/secrets)
create table if not exists public.store_settings (
  id integer primary key check (id = 1),
  store_name text not null default 'Erisbd.store',
  announcement_enabled boolean not null default true,
  announcement_text text not null default 'Free delivery over ৳3,500 · Cash on Delivery · Order on WhatsApp: 01540663054 · Nationwide delivery in Bangladesh',
  hero_eyebrow text not null default 'Everyday Essentials · Bangladesh',
  hero_headline text not null default 'Thoughtful goods for everyday life.',
  hero_subheadline text not null default '',
  hero_cta_label text not null default 'Explore Collection',
  hero_slide_interval_sec integer not null default 10,
  hero_slides jsonb not null default '[]'::jsonb,
  whatsapp_number text not null default '8801540663054',
  support_phone text not null default '+880 1540-663054',
  support_email text not null default 'joyrahmanr@gmail.com',
  showroom_address text not null default 'Sylhet 3100, Bangladesh',
  dhaka_delivery_fee numeric(12, 2) not null default 60,
  outside_dhaka_delivery_fee numeric(12, 2) not null default 130,
  free_delivery_threshold numeric(12, 2) not null default 3500,
  bkash_number text not null default '',
  nagad_number text not null default '',
  hidden_categories jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.store_settings
  add column if not exists hidden_categories jsonb not null default '[]'::jsonb;

alter table public.store_settings enable row level security;

insert into public.store_settings (id)
values (1)
on conflict (id) do nothing;

drop policy if exists "Public can view store settings" on public.store_settings;
create policy "Public can view store settings"
  on public.store_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Admin can update store settings" on public.store_settings;
create policy "Admin can update store settings"
  on public.store_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 7. Product Images Storage Bucket (public read, admin-only upload/delete)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Admin can upload product images" on storage.objects;
create policy "Admin can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admin can update product images" on storage.objects;
create policy "Admin can update product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admin can delete product images" on storage.objects;
create policy "Admin can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- 8. Explicit table & function grants (RLS policies still enforce admin checks)
grant usage on schema public to anon, authenticated;

grant select on public.products, public.coupons, public.reviews, public.store_settings to anon, authenticated;
grant insert on public.orders, public.reviews to anon, authenticated;

grant select on public.admin_users to authenticated;
grant insert, update, delete on public.products, public.coupons, public.store_settings to authenticated;
grant select, update, delete on public.orders to authenticated;
grant delete on public.reviews to authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.track_order(text) to anon, authenticated;
