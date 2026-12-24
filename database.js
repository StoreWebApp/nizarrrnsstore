-- Jalankan sekali di Supabase: SQL Editor > New query > tempel semua > Run
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  nama text not null, deskripsi text default '', gambar text default '',
  harga integer not null check (harga >= 0),
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.product_files (
  product_id uuid primary key references public.products on delete cascade,
  url text not null
);
create table public.orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  metode text not null check (metode in ('DANA','OVO','GoPay','QRIS','Cash')),
  total integer not null default 0,
  status text not null default 'menunggu' check (status in ('menunggu','lunas','batal')),
  created_at timestamptz not null default now()
);
create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  nama text not null, harga integer not null
);
create table public.settings (
  id int primary key check (id = 1),
  dana text default '', ovo text default '', gopay text default '', qris_url text default ''
);
insert into public.settings (id) values (1);
create table public.login_gagal (username text not null, waktu timestamptz not null default now());

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create function public.buat_profil() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, lower(new.raw_user_meta_data->>'username'));
  return new;
end $$;
create trigger user_baru after insert on auth.users for each row execute function public.buat_profil();

create function public.username_dipakai(p_username text) returns boolean language sql security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where username = lower(p_username)) $$;

-- Email hanya dikembalikan jika password benar; dibatasi 5 kali gagal per 15 menit
create function public.login_email(p_username text, p_password text) returns text language plpgsql security definer set search_path = '' as $$
declare hasil text;
begin
  if (select count(*) from public.login_gagal where username = lower(p_username) and waktu > now() - interval '15 minutes') >= 5 then
    return null;
  end if;
  select u.email into hasil from auth.users u join public.profiles p on p.id = u.id
   where p.username = lower(p_username) and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password);
  if hasil is null then insert into public.login_gagal (username) values (lower(p_username)); end if;
  return hasil;
end $$;

-- Total dihitung di server, jadi harga tidak bisa diubah dari browser
create function public.buat_pesanan(p_ids uuid[], p_metode text) returns bigint language plpgsql security definer set search_path = '' as $$
declare no bigint;
begin
  if auth.uid() is null then raise exception 'Silakan login'; end if;
  if (select count(*) from public.orders where user_id = auth.uid() and status = 'menunggu') >= 5 then
    raise exception 'Selesaikan dulu pesanan yang menunggu';
  end if;
  insert into public.orders (user_id, metode) values (auth.uid(), p_metode) returning id into no;
  insert into public.order_items (order_id, product_id, nama, harga)
    select no, id, nama, harga from public.products where id = any(p_ids) and aktif;
  if not found then raise exception 'Produk tidak tersedia'; end if;
  update public.orders set total = (select sum(harga) from public.order_items where order_id = no) where id = no;
  return no;
end $$;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_files enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.settings enable row level security;
alter table public.login_gagal enable row level security;

create policy p_lihat on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy pr_lihat on public.products for select to authenticated using (aktif or public.is_admin());
create policy pr_admin on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy f_lihat on public.product_files for select to authenticated using (
  public.is_admin() or exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
    where i.product_id = product_files.product_id and o.user_id = auth.uid() and o.status = 'lunas'));
create policy f_admin on public.product_files for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy o_lihat on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy o_ubah on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy i_lihat on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
create policy s_lihat on public.settings for select to authenticated using (true);
create policy s_ubah on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter publication supabase_realtime add table public.products, public.orders;
