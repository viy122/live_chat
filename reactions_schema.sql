-- Safe to run multiple times
create table if not exists public.reactions (
  id         uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  emoji      text not null,
  created_at timestamptz default now(),
  unique(message_id, user_id)
);

alter table public.reactions enable row level security;

drop policy if exists "reactions_select" on public.reactions;
create policy "reactions_select" on public.reactions for select using (
  exists (
    select 1 from public.messages m
    join public.chat_members cm on cm.chat_id = m.chat_id
    where m.id = reactions.message_id and cm.user_id = auth.uid()
  )
);

drop policy if exists "reactions_insert" on public.reactions;
create policy "reactions_insert" on public.reactions for insert with check (
  auth.uid() = user_id and
  exists (
    select 1 from public.messages m
    join public.chat_members cm on cm.chat_id = m.chat_id
    where m.id = message_id and cm.user_id = auth.uid()
  )
);

drop policy if exists "reactions_update" on public.reactions;
create policy "reactions_update" on public.reactions for update using (auth.uid() = user_id);

drop policy if exists "reactions_delete" on public.reactions;
create policy "reactions_delete" on public.reactions for delete using (auth.uid() = user_id);

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'reactions'
  ) then
    alter publication supabase_realtime add table public.reactions;
  end if;
end $$;
