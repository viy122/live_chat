-- Safe to run multiple times

-- 1. Read receipts
create table if not exists public.message_reads (
  message_id uuid references public.messages(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  read_at    timestamptz default now(),
  primary key (message_id, user_id)
);

alter table public.message_reads enable row level security;

drop policy if exists "reads_select" on public.message_reads;
create policy "reads_select" on public.message_reads for select using (
  exists (
    select 1 from public.messages m
    join public.chat_members cm on cm.chat_id = m.chat_id
    where m.id = message_reads.message_id and cm.user_id = auth.uid()
  )
);

drop policy if exists "reads_insert" on public.message_reads;
create policy "reads_insert" on public.message_reads for insert with check (auth.uid() = user_id);

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'message_reads'
  ) then
    alter publication supabase_realtime add table public.message_reads;
  end if;
end $$;

-- 2. Reply-to column
alter table public.messages
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null;

-- 3. Unsend policy
drop policy if exists "messages_delete" on public.messages;
create policy "messages_delete" on public.messages for delete using (auth.uid() = sender_id);

-- 4. Avatar
alter table public.profiles
  add column if not exists avatar_url text;
