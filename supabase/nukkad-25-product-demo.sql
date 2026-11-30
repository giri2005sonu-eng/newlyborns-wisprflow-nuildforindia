-- Nukkad demo dataset: one neighbourhood shop and 25 products.
-- Run this entire file in Supabase Dashboard > SQL Editor > New query.
-- It is safe to run again: matching demo rows are updated rather than duplicated.

create table if not exists public.profiles (
  id uuid primary key,
  display_name text not null,
  phone text unique,
  role text not null check (role in ('merchant', 'shopper')),
  preferred_language text not null default 'en-IN',
  created_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  name text not null,
  shop_type text not null,
  address text not null,
  latitude numeric(9,6) not null,
  longitude numeric(9,6) not null,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key,
  name text not null,
  brand text,
  category text not null,
  barcode text unique,
  default_unit text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity >= 0),
  unit text not null,
  price numeric(10,2) not null check (price >= 0),
  is_available boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (shop_id, product_id)
);

alter table public.shops enable row level security;
alter table public.products enable row level security;
alter table public.inventory_items enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.shops, public.products, public.inventory_items to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'shops' and policyname = 'Public can read shops') then
    create policy "Public can read shops" on public.shops for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products' and policyname = 'Public can read products') then
    create policy "Public can read products" on public.products for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'inventory_items' and policyname = 'Public can read available inventory') then
    create policy "Public can read available inventory" on public.inventory_items for select using (is_available = true and quantity > 0);
  end if;
end $$;

-- Fictional merchant and shop. Location is only presentation data.
insert into public.profiles (id, display_name, phone, role, preferred_language)
values ('81000000-0000-0000-0000-000000000001', 'Sharma Kirana Owner', '+919900001001', 'merchant', 'hi-IN')
on conflict (id) do update set display_name = excluded.display_name, preferred_language = excluded.preferred_language;

insert into public.shops (id, owner_id, name, shop_type, address, latitude, longitude, is_open)
values ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'Sharma Kirana Store', 'Kirana', 'B-42, Lajpat Nagar, New Delhi', 28.567900, 77.243900, true)
on conflict (id) do update set name = excluded.name, shop_type = excluded.shop_type, address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude, is_open = excluded.is_open;

insert into public.products (id, name, brand, category, barcode, default_unit) values
  ('83000000-0000-0000-0000-000000000001', 'Aashirvaad Whole Wheat Atta', 'Aashirvaad', 'Grocery', '8909000000001', '5 kg'),
  ('83000000-0000-0000-0000-000000000002', 'Amul Taaza Milk', 'Amul', 'Dairy', '8909000000002', '1 L'),
  ('83000000-0000-0000-0000-000000000003', 'Parle-G Biscuits', 'Parle', 'Snacks', '8909000000003', '800 g'),
  ('83000000-0000-0000-0000-000000000004', 'Tata Iodised Salt', 'Tata', 'Grocery', '8909000000004', '1 kg'),
  ('83000000-0000-0000-0000-000000000005', 'Fortune Sunflower Oil', 'Fortune', 'Grocery', '8909000000005', '1 L'),
  ('83000000-0000-0000-0000-000000000006', 'Tata Tea Premium', 'Tata', 'Grocery', '8909000000006', '500 g'),
  ('83000000-0000-0000-0000-000000000007', 'Maggi 2-Minute Noodles', 'Maggi', 'Snacks', '8909000000007', 'Pack of 12'),
  ('83000000-0000-0000-0000-000000000008', 'Surf Excel Easy Wash', 'Surf Excel', 'Grocery', '8909000000008', '1 kg'),
  ('83000000-0000-0000-0000-000000000009', 'Dettol Original Soap', 'Dettol', 'Personal care', '8909000000009', '125 g'),
  ('83000000-0000-0000-0000-000000000010', 'Britannia Good Day Cashew Cookies', 'Britannia', 'Snacks', '8909000000010', '200 g'),
  ('83000000-0000-0000-0000-000000000011', 'Britannia White Bread', 'Britannia', 'Snacks', '8909000000011', '400 g'),
  ('83000000-0000-0000-0000-000000000012', 'Cadbury Dairy Milk', 'Cadbury', 'Snacks', '8909000000012', '50 g'),
  ('83000000-0000-0000-0000-000000000013', 'Thums Up', 'Coca-Cola', 'Beverages', '8909000000013', '750 ml'),
  ('83000000-0000-0000-0000-000000000014', 'Savlon Antiseptic Liquid', 'Savlon', 'Personal care', '8909000000014', '100 ml'),
  ('83000000-0000-0000-0000-000000000015', 'Fevicol MR Adhesive', 'Fevicol', 'Hardware', '8909000000015', '100 g'),
  ('83000000-0000-0000-0000-000000000016', 'Wipro LED Bulb', 'Wipro', 'Electrical', '8909000000016', '9 W'),
  ('83000000-0000-0000-0000-000000000017', 'Eveready AA Batteries', 'Eveready', 'Electrical', '8909000000017', 'Pack of 2'),
  ('83000000-0000-0000-0000-000000000018', 'Taparia Combination Pliers', 'Taparia', 'Hardware', '8909000000018', '6 inch'),
  ('83000000-0000-0000-0000-000000000019', 'Classmate Notebook', 'Classmate', 'Stationery', '8909000000019', '200 pages'),
  ('83000000-0000-0000-0000-000000000020', 'Apsara Platinum Pencils', 'Apsara', 'Stationery', '8909000000020', 'Pack of 10'),
  ('83000000-0000-0000-0000-000000000021', 'Cello Blue Ball Pen', 'Cello', 'Stationery', '8909000000021', '1 pen'),
  ('83000000-0000-0000-0000-000000000022', 'Fevi Stick', 'Fevicol', 'Stationery', '8909000000022', '15 g'),
  ('83000000-0000-0000-0000-000000000023', 'Camlin Colour Pencils', 'Camlin', 'Stationery', '8909000000023', 'Pack of 12'),
  ('83000000-0000-0000-0000-000000000024', 'Maped Student Scissors', 'Maped', 'Stationery', '8909000000024', '5 inch'),
  ('83000000-0000-0000-0000-000000000025', 'A4 Copier Paper', 'Nukkad Demo', 'Stationery', '8909000000025', '100 sheets')
on conflict (id) do update set name = excluded.name, brand = excluded.brand, category = excluded.category, barcode = excluded.barcode, default_unit = excluded.default_unit;

insert into public.inventory_items (id, shop_id, product_id, quantity, unit, price, is_available) values
  ('84000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000001', 18, 'packs', 325.00, true),
  ('84000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000002', 25, 'packets', 30.00, true),
  ('84000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000003', 15, 'packs', 75.00, true),
  ('84000000-0000-0000-0000-000000000004', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000004', 10, 'packs', 28.00, true),
  ('84000000-0000-0000-0000-000000000005', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000005', 12, 'bottles', 160.00, true),
  ('84000000-0000-0000-0000-000000000006', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000006', 9, 'packs', 285.00, true),
  ('84000000-0000-0000-0000-000000000007', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000007', 20, 'packs', 168.00, true),
  ('84000000-0000-0000-0000-000000000008', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000008', 7, 'packs', 135.00, true),
  ('84000000-0000-0000-0000-000000000009', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000009', 16, 'bars', 42.00, true),
  ('84000000-0000-0000-0000-000000000010', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000010', 14, 'packs', 40.00, true),
  ('84000000-0000-0000-0000-000000000011', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000011', 8, 'loaves', 50.00, true),
  ('84000000-0000-0000-0000-000000000012', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000012', 22, 'bars', 40.00, true),
  ('84000000-0000-0000-0000-000000000013', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000013', 18, 'bottles', 40.00, true),
  ('84000000-0000-0000-0000-000000000014', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000014', 6, 'bottles', 38.00, true),
  ('84000000-0000-0000-0000-000000000015', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000015', 8, 'tubes', 45.00, true),
  ('84000000-0000-0000-0000-000000000016', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000016', 14, 'pieces', 85.00, true),
  ('84000000-0000-0000-0000-000000000017', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000017', 11, 'packs', 45.00, true),
  ('84000000-0000-0000-0000-000000000018', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000018', 6, 'pieces', 180.00, true),
  ('84000000-0000-0000-0000-000000000019', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000019', 24, 'notebooks', 65.00, true),
  ('84000000-0000-0000-0000-000000000020', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000020', 18, 'packs', 45.00, true),
  ('84000000-0000-0000-0000-000000000021', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000021', 40, 'pieces', 10.00, true),
  ('84000000-0000-0000-0000-000000000022', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000022', 13, 'pieces', 30.00, true),
  ('84000000-0000-0000-0000-000000000023', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000023', 10, 'packs', 75.00, true),
  ('84000000-0000-0000-0000-000000000024', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000024', 9, 'pieces', 55.00, true),
  ('84000000-0000-0000-0000-000000000025', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000025', 17, 'packs', 95.00, true)
on conflict (shop_id, product_id) do update set quantity = excluded.quantity, unit = excluded.unit, price = excluded.price, is_available = excluded.is_available, updated_at = now();

-- Expected result: 25 rows for Sharma Kirana Store.
select p.name, i.quantity, i.unit, i.price
from public.inventory_items i
join public.products p on p.id = i.product_id
join public.shops s on s.id = i.shop_id
where s.name = 'Sharma Kirana Store'
order by p.name;
