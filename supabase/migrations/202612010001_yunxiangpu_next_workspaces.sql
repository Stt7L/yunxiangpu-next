-- Next-only user workspace. This migration does not modify any legacy Demo table
-- or auth config. Every access is scoped to the authenticated owner's UUID.
begin;
create table if not exists public.yunxiangpu_next_workspaces (
    user_id uuid primary key references auth.users(id) on delete cascade,
    snapshot jsonb not null default '{}'::jsonb,
    revision bigint not null default 1 check (revision >= 1),
    updated_at timestamptz not null default now(),
    constraint yunxiangpu_next_snapshot_object check (jsonb_typeof(snapshot) = 'object'),
    constraint yunxiangpu_next_snapshot_size check (octet_length(snapshot::text) <= 8388608)
);
alter table public.yunxiangpu_next_workspaces enable row level security;
alter table public.yunxiangpu_next_workspaces force row level security;
revoke all on public.yunxiangpu_next_workspaces from public, anon, authenticated;
grant select, insert, update on public.yunxiangpu_next_workspaces to authenticated;
create policy "next_workspace_read_own" on public.yunxiangpu_next_workspaces
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "next_workspace_insert_own" on public.yunxiangpu_next_workspaces
    for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "next_workspace_update_own" on public.yunxiangpu_next_workspaces
    for update to authenticated using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
create function public.yunxiangpu_next_workspace_touch() returns trigger
    language plpgsql security invoker set search_path = '' as $$
begin
    if new.user_id <> old.user_id or new.revision <> old.revision + 1 then
        raise exception 'Invalid workspace revision' using errcode = '23514';
    end if;
    new.updated_at := now();
    return new;
end;
$$;
create trigger yunxiangpu_next_workspace_touch
    before update on public.yunxiangpu_next_workspaces
    for each row execute function public.yunxiangpu_next_workspace_touch();
commit;
