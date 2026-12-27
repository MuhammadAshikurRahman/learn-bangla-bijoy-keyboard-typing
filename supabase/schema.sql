-- Supabase Dashboard → SQL Editor-এ পুরোটা পেস্ট করে একবার Run করুন (আবার চালালেও ক্ষতি নেই)।

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  mobile text not null default '' check (char_length(mobile) <= 20),
  plan text not null default 'free' check (plan in ('free', 'premium')),
  created_at timestamptz not null default now()
);

create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 65536),
  updated_at timestamptz not null default now()
);

-- নতুন ব্যবহারকারী হলে profile নিজে থেকে তৈরি হবে
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- প্রত্যেকে শুধু নিজের সারি দেখতে/বদলাতে পারবে
alter table public.profiles enable row level security;
alter table public.progress enable row level security;

-- গুরুত্বপূর্ণ: ব্যবহারকারী শুধু name ও mobile বদলাতে পারবে; plan বদলানো যাবে শুধু সার্ভার/ড্যাশবোর্ড থেকে
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, mobile) on public.profiles to authenticated;
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "own profile edit" on public.profiles;
create policy "own profile edit" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ভবিষ্যতের প্রিমিয়াম পাঠ: কনটেন্ট থাকবে এখানে (JavaScript বান্ডিলে নয়), আর পাবে শুধু premium ব্যবহারকারী
create table if not exists public.premium_lessons (
  id text primary key,
  content jsonb not null
);
alter table public.premium_lessons enable row level security;
revoke all on public.premium_lessons from anon, authenticated;
grant select on public.premium_lessons to authenticated;
drop policy if exists "premium only" on public.premium_lessons;
create policy "premium only" on public.premium_lessons for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'premium'));
