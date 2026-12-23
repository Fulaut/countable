-- Each person's diary, goals, workouts and lists, kept as the same small records the app stores on the device.
create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^(core|training|diary:\d{4}-\d{2}-\d{2})$'),
  value jsonb not null check (octet_length(value::text) <= 4000000),
  -- Goes up by one on every change. A device may only replace the version it last saw.
  version integer not null check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.records enable row level security;
revoke all on public.records from anon, authenticated;
grant select, insert, update, delete on public.records to authenticated;

create policy "People read their own records" on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "People add their own records" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "People change their own records" on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "People delete their own records" on public.records for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger records_touch before update on public.records for each row execute function public.touch_updated_at();

-- App stores require that people can delete their account from inside the app. Their records go with it.
create function public.delete_own_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
