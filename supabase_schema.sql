-- ============================================================
-- Run this entire file in the Supabase SQL Editor
-- ============================================================
-- 1. PROFILES (mirrors auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz default now()
);
-- Auto-create profile on signup
create or replace function public.handle_new_user() returns trigger language plpgsql security definer as $$ begin
insert into public.proafiles (id, username)
values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'username',
      split_part(new.email, '@', 1)
    )
  );
return new;
end;
$$;
create trigger on_auth_user_created
after
insert on auth.users for each row execute procedure public.handle_new_user();
-- 2. CHATS
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  is_group boolean default false,
  group_name text,
  created_at timestamptz default now()
);
-- 3. CHAT MEMBERS
create table public.chat_members (
  chat_id uuid references public.chats(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (chat_id, user_id)
);
-- 4. MESSAGES
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references public.chats(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete
  set null,
    content text,
    image_url text,
    created_at timestamptz default now()
);
-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
-- Profiles: anyone can read, owner can update
create policy "profiles_select" on public.profiles for
select using (true);
create policy "profiles_update" on public.profiles for
update using (auth.uid() = id);
-- Chats: only members can see
create policy "chats_select" on public.chats for
select using (
    exists (
      select 1
      from public.chat_members
      where chat_id = id
        and user_id = auth.uid()
    )
  );
create policy "chats_insert" on public.chats for
insert with check (true);
-- Chat members: only members can see their chats, insert for creation
create policy "members_select" on public.chat_members for
select using (user_id = auth.uid());
create policy "members_insert" on public.chat_members for
insert with check (true);
-- Messages: only chat members can read/write
create policy "messages_select" on public.messages for
select using (
    exists (
      select 1
      from public.chat_members
      where chat_id = messages.chat_id
        and user_id = auth.uid()
    )
  );
create policy "messages_insert" on public.messages for
insert with check (
    exists (
      select 1
      from public.chat_members
      where chat_id = messages.chat_id
        and user_id = auth.uid()
    )
  );
-- ============================================================
-- STORAGE BUCKET for chat images
-- ============================================================
insert into storage.buckets (id, name, public)
values ('chat-images', 'chat-images', true);
create policy "chat_images_upload" on storage.objects for
insert with check (
    bucket_id = 'chat-images'
    and auth.role() = 'authenticated'
  );
create policy "chat_images_read" on storage.objects for
select using (bucket_id = 'chat-images');
-- ============================================================
-- REALTIME: enable for messages table
-- ============================================================
alter publication supabase_realtime
add table public.messages;
alter publication supabase_realtime
add table public.chats;
alter publication supabase_realtime
add table public.chat_members;