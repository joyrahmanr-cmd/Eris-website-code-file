-- =====================================================================
-- Erisbd.store — Non-Destructive Feature Update Migration (001)
-- Safe to run on your EXISTING live Supabase database (idempotent).
-- Adds: Pre-Order fields, Stock threshold/backorder, bKash Payment
-- Verification, Atomic Order/Stock RPCs, Order Receipt RPC, and
-- dynamic About Us CMS table with Row Level Security.
-- Run in: Supabase Dashboard -> SQL Editor -> Run
-- =====================================================================

-- 1. Product pre-order & inventory fields
alter table public.products
  add column if not exists is_preorder boolean not null default false;

alter table public.products
  add column if not exists low_stock_threshold integer not null default 5
  check (low_stock_threshold >= 0);

alter table public.products
  add column if not exists allow_backorders boolean not null default false;

-- 2. Order pre-order, advance payment, verification & inventory tracking fields
alter table public.orders
  add column if not exists is_preorder boolean not null default false;

alter table public.orders
  add column if not exists advance_required numeric(12, 2) not null default 0
  check (advance_required >= 0);

alter table public.orders
  add column if not exists remaining_balance numeric(12, 2) not null default 0
  check (remaining_balance >= 0);

alter table public.orders
  add column if not exists payment_verification_status text not null default 'not_required';

alter table public.orders
  add column if not exists payment_submitted_at timestamptz;

alter table public.orders
  add column if not exists payment_verified_at timestamptz;

alter table public.orders
  add column if not exists payment_admin_note text;

alter table public.orders
  add column if not exists stock_deducted boolean not null default false;

alter table public.orders
  add column if not exists stock_restored boolean not null default false;

-- Relax & update status check constraint cleanly to support both regular & pre-order statuses
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (
  status in (
    'Pending',
    'Confirmed',
    'Shipped',
    'Delivered',
    'Cancelled',
    'Pre-Order Pending Payment',
    'Pre-Order Payment Submitted',
    'Pre-Order Confirmed',
    'Pre-Order Processing',
    'Ready for Delivery',
    'Completed'
  )
);

alter table public.orders drop constraint if exists orders_payment_verification_status_check;
alter table public.orders add constraint orders_payment_verification_status_check check (
  payment_verification_status in (
    'not_required',
    'pending',
    'submitted',
    'verified',
    'rejected',
    'info_requested'
  )
);

-- Allow anon/authenticated inserts for both Pending and Pre-Order Pending Payment / Payment Submitted
drop policy if exists "Anyone can place a new pending order" on public.orders;
create policy "Anyone can place a new pending order"
  on public.orders for insert
  to anon, authenticated
  with check (
    status in ('Pending', 'Pre-Order Pending Payment', 'Pre-Order Payment Submitted')
    and payment_verification_status in ('not_required', 'pending', 'submitted')
    and length(trim(customer_name)) > 0
    and length(trim(phone)) > 0
    and total >= 0
  );

-- 3. Dynamic About Us CMS table (single row id = 1)
create table if not exists public.about_content (
  id integer primary key check (id = 1),
  published boolean not null default true,
  headline text not null default 'Thoughtful goods for everyday life in Bangladesh.',
  subheadline text not null default '',
  sections jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.about_content enable row level security;

insert into public.about_content (id, published, headline, subheadline, sections)
values (
  1,
  true,
  'About Erisbd.store',
  'Curated everyday essentials delivered nationwide from Sylhet, Bangladesh.',
  '[]'::jsonb
)
on conflict (id) do nothing;

drop policy if exists "Public can view published about content" on public.about_content;
create policy "Public can view published about content"
  on public.about_content for select
  to anon, authenticated
  using (published = true or public.is_admin());

drop policy if exists "Admin manages about content" on public.about_content;
create policy "Admin manages about content"
  on public.about_content for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.about_content to anon, authenticated;
grant insert, update, delete on public.about_content to authenticated;

-- 4. Atomic Server-Side Order Placement + Stock Deduction RPC
-- Prevents overselling on concurrent orders & skips stock limits for pre-order / backorder items.
create or replace function public.place_order_atomic(p_order jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_prod record;
  v_qty integer;
  v_prod_id text;
  v_order_id text := trim(coalesce(p_order ->> 'id', ''));
  v_customer_name text := trim(coalesce(p_order ->> 'customer_name', ''));
  v_phone text := trim(coalesce(p_order ->> 'phone', ''));
  v_status text := coalesce(p_order ->> 'status', 'Pending');
  v_verif_status text := coalesce(p_order ->> 'payment_verification_status', 'not_required');
  v_is_preorder boolean := coalesce((p_order ->> 'is_preorder')::boolean, false);
  v_items jsonb := coalesce(p_order -> 'items', '[]'::jsonb);
  v_stock_deducted boolean := false;
  v_trx_id text := nullif(trim(coalesce(p_order ->> 'trx_id', '')), '');
begin
  if v_order_id = '' or v_customer_name = '' or v_phone = '' then
    return jsonb_build_object('ok', false, 'error', 'Missing required order fields.');
  end if;

  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Order must include at least one item.');
  end if;

  -- Enforce safe initial statuses (customers can never mark an order verified/confirmed)
  if v_status not in ('Pending', 'Pre-Order Pending Payment', 'Pre-Order Payment Submitted') then
    v_status := case when v_is_preorder then 'Pre-Order Pending Payment' else 'Pending' end;
  end if;
  if v_verif_status not in ('not_required', 'pending', 'submitted') then
    v_verif_status := case when v_trx_id is not null then 'submitted' else 'pending' end;
  end if;

  -- Lock and validate/deduct stock for regular (non-preorder) products atomically
  for v_item in select * from jsonb_array_elements(v_items) loop
    v_prod_id := coalesce(v_item ->> 'productId', '');
    v_qty := greatest(0, coalesce((v_item ->> 'quantity')::integer, 0));

    if v_prod_id = '' or v_qty <= 0 then
      return jsonb_build_object('ok', false, 'error', 'Invalid item quantity.');
    end if;

    select id, title, stock, is_preorder, allow_backorders, variants
      into v_prod
      from public.products
      where id = v_prod_id
      for update;

    if not found then
      return jsonb_build_object('ok', false, 'error', format('Product not found: %s', v_prod_id));
    end if;

    -- Skip strict stock restriction for pre-order products
    if coalesce(v_prod.is_preorder, false) = false and coalesce((v_item ->> 'isPreOrder')::boolean, false) = false then
      if coalesce(v_prod.allow_backorders, false) = false and v_prod.stock < v_qty then
        return jsonb_build_object(
          'ok', false,
          'error', format('Sorry, "%s" only has %s left in stock.', v_prod.title, v_prod.stock)
        );
      end if;

      update public.products
        set stock = greatest(0, stock - v_qty)
        where id = v_prod.id;

      v_stock_deducted := true;
    end if;
  end loop;

  insert into public.orders (
    id,
    customer_name,
    phone,
    division,
    district,
    address,
    delivery_zone,
    payment_method,
    trx_id,
    note,
    items,
    subtotal,
    discount,
    coupon_code,
    delivery_fee,
    total,
    status,
    notification_status,
    courier_name,
    tracking_code,
    is_preorder,
    advance_required,
    remaining_balance,
    payment_verification_status,
    payment_submitted_at,
    stock_deducted,
    stock_restored,
    created_at
  ) values (
    v_order_id,
    v_customer_name,
    v_phone,
    coalesce(p_order ->> 'division', ''),
    coalesce(p_order ->> 'district', ''),
    coalesce(p_order ->> 'address', ''),
    coalesce(p_order ->> 'delivery_zone', 'Outside Dhaka'),
    coalesce(p_order ->> 'payment_method', 'Cash on Delivery'),
    v_trx_id,
    nullif(trim(coalesce(p_order ->> 'note', '')), ''),
    v_items,
    greatest(0, coalesce((p_order ->> 'subtotal')::numeric, 0)),
    greatest(0, coalesce((p_order ->> 'discount')::numeric, 0)),
    nullif(trim(coalesce(p_order ->> 'coupon_code', '')), ''),
    greatest(0, coalesce((p_order ->> 'delivery_fee')::numeric, 0)),
    greatest(0, coalesce((p_order ->> 'total')::numeric, 0)),
    v_status,
    null,
    null,
    null,
    v_is_preorder,
    greatest(0, coalesce((p_order ->> 'advance_required')::numeric, 0)),
    greatest(0, coalesce((p_order ->> 'remaining_balance')::numeric, 0)),
    v_verif_status,
    case when v_trx_id is not null then now() else null end,
    v_stock_deducted,
    false,
    coalesce((p_order ->> 'created_at')::timestamptz, now())
  );

  return jsonb_build_object(
    'ok', true,
    'id', v_order_id,
    'stock_deducted', v_stock_deducted
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Duplicate order ID. Please retry.');
  when others then
    return jsonb_build_object('ok', false, 'error', sqlerrm);
end;
$$;

grant execute on function public.place_order_atomic(jsonb) to anon, authenticated;

-- 5. Safe Customer bKash Transaction ID Submission RPC
-- Requires BOTH matching order_id and phone number; blocks duplicate submission when already submitted/verified.
create or replace function public.submit_bkash_trx_id(
  p_order_id text,
  p_phone text,
  p_trx_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_clean_trx text := upper(trim(coalesce(p_trx_id, '')));
  v_phone_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_order_phone_digits text;
begin
  if length(v_clean_trx) < 6 or length(v_clean_trx) > 40 then
    return jsonb_build_object('ok', false, 'error', 'Please enter a valid bKash Transaction ID (6–40 characters).');
  end if;

  if length(v_phone_digits) < 10 then
    return jsonb_build_object('ok', false, 'error', 'Please enter the mobile number used for this order.');
  end if;

  select * into v_order
    from public.orders
    where upper(id) = upper(trim(coalesce(p_order_id, '')))
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found. Please check your Order ID.');
  end if;

  v_order_phone_digits := regexp_replace(coalesce(v_order.phone, ''), '\D', '', 'g');
  -- Normalize BD 8801... vs 01...
  if right(v_order_phone_digits, 10) <> right(v_phone_digits, 10) then
    return jsonb_build_object('ok', false, 'error', 'Order ID and mobile number do not match.');
  end if;

  if v_order.payment_verification_status = 'verified' then
    return jsonb_build_object('ok', false, 'error', 'Payment for this order is already verified.');
  end if;

  if v_order.payment_verification_status = 'submitted' and coalesce(v_order.trx_id, '') <> '' then
    return jsonb_build_object('ok', false, 'error', 'A Transaction ID has already been submitted and is awaiting verification.');
  end if;

  -- Prevent reusing the exact same TrxID on another order
  if exists (
    select 1 from public.orders
    where id <> v_order.id
      and upper(coalesce(trx_id, '')) = v_clean_trx
      and payment_verification_status in ('submitted', 'verified')
  ) then
    return jsonb_build_object('ok', false, 'error', 'This Transaction ID has already been used on another order.');
  end if;

  update public.orders
    set
      trx_id = v_clean_trx,
      payment_verification_status = 'submitted',
      payment_submitted_at = now(),
      payment_admin_note = null,
      status = case
        when is_preorder and status = 'Pre-Order Pending Payment' then 'Pre-Order Payment Submitted'
        else status
      end
    where id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'trx_id', v_clean_trx,
    'payment_verification_status', 'submitted',
    'payment_submitted_at', now()
  );
end;
$$;

grant execute on function public.submit_bkash_trx_id(text, text, text) to anon, authenticated;

-- 6. Admin-Only Payment Verification RPC
create or replace function public.admin_verify_order_payment(
  p_order_id text,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_action text := lower(trim(coalesce(p_action, '')));
  v_next_verif text;
  v_next_status text;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'Admin authorization required.');
  end if;

  if v_action not in ('verify', 'reject', 'info_requested') then
    return jsonb_build_object('ok', false, 'error', 'Invalid verification action.');
  end if;

  select * into v_order
    from public.orders
    where id = trim(p_order_id)
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found.');
  end if;

  if v_action = 'verify' then
    v_next_verif := 'verified';
    v_next_status := case
      when v_order.is_preorder then 'Pre-Order Confirmed'
      when v_order.status = 'Pending' then 'Confirmed'
      else v_order.status
    end;
  elsif v_action = 'reject' then
    v_next_verif := 'rejected';
    v_next_status := case
      when v_order.is_preorder then 'Pre-Order Pending Payment'
      else v_order.status
    end;
  else
    v_next_verif := 'info_requested';
    v_next_status := v_order.status;
  end if;

  update public.orders
    set
      payment_verification_status = v_next_verif,
      payment_verified_at = case when v_action = 'verify' then now() else payment_verified_at end,
      payment_admin_note = nullif(trim(coalesce(p_note, '')), ''),
      status = v_next_status
    where id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'payment_verification_status', v_next_verif,
    'status', v_next_status
  );
end;
$$;

grant execute on function public.admin_verify_order_payment(text, text, text) to authenticated;

-- 7. Admin-Only Order Status Update with Atomic Stock Restoration on Cancel
create or replace function public.admin_update_order_status(
  p_order_id text,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_item jsonb;
  v_qty integer;
  v_restored boolean := false;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'Admin authorization required.');
  end if;

  select * into v_order
    from public.orders
    where id = trim(p_order_id)
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found.');
  end if;

  -- Restore stock once if transitioning to Cancelled after stock was deducted
  if p_status = 'Cancelled' and coalesce(v_order.stock_deducted, false) = true and coalesce(v_order.stock_restored, false) = false then
    for v_item in select * from jsonb_array_elements(coalesce(v_order.items, '[]'::jsonb)) loop
      v_qty := greatest(0, coalesce((v_item ->> 'quantity')::integer, 0));
      if v_qty > 0 and coalesce((v_item ->> 'isPreOrder')::boolean, false) = false then
        update public.products
          set stock = stock + v_qty
          where id = (v_item ->> 'productId')
            and is_preorder = false;
      end if;
    end loop;
    v_restored := true;
  end if;

  update public.orders
    set
      status = p_status,
      stock_restored = case when v_restored then true else stock_restored end
    where id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'status', p_status,
    'stock_restored', v_restored or coalesce(v_order.stock_restored, false)
  );
end;
$$;

grant execute on function public.admin_update_order_status(text, text) to authenticated;

-- 8. Updated Public Order Tracker RPC (includes pre-order & payment verification status; masks TrxID for privacy)
drop function if exists public.track_order(text);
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
  is_preorder boolean,
  advance_required numeric,
  remaining_balance numeric,
  payment_verification_status text,
  payment_submitted_at timestamptz,
  payment_admin_note text,
  trx_id_masked text,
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
    o.is_preorder,
    o.advance_required,
    o.remaining_balance,
    o.payment_verification_status,
    o.payment_submitted_at,
    o.payment_admin_note,
    case
      when o.trx_id is not null and length(o.trx_id) > 4
        then repeat('•', greatest(2, length(o.trx_id) - 4)) || right(o.trx_id, 4)
      when o.trx_id is not null
        then '••••'
      else null
    end as trx_id_masked,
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

-- 9. Private Order Receipt Lookup RPC (reveals full TrxID ONLY when Order ID + mobile both match)
create or replace function public.get_order_receipt(
  p_order_id text,
  p_phone text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order record;
  v_phone_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_order_phone_digits text;
begin
  if length(trim(coalesce(p_order_id, ''))) < 4 or length(v_phone_digits) < 10 then
    return jsonb_build_object('ok', false, 'error', 'Enter both your Order ID and mobile number.');
  end if;

  select * into v_order
    from public.orders
    where upper(id) = upper(trim(p_order_id));

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found.');
  end if;

  v_order_phone_digits := regexp_replace(coalesce(v_order.phone, ''), '\D', '', 'g');
  if right(v_order_phone_digits, 10) <> right(v_phone_digits, 10) then
    return jsonb_build_object('ok', false, 'error', 'Order ID and mobile number do not match.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'trx_id', v_order.trx_id,
    'payment_verification_status', v_order.payment_verification_status,
    'payment_submitted_at', v_order.payment_submitted_at,
    'payment_admin_note', v_order.payment_admin_note
  );
end;
$$;

grant execute on function public.get_order_receipt(text, text) to anon, authenticated;
