-- Next-only shared catalog overrides. Original Demo and prior tables unchanged.
begin;
create function public.yunxiangpu_next_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and lower(u.email) = '1368792662@qq.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.yunxiangpu_next_is_admin() from public, anon, authenticated;
grant execute on function public.yunxiangpu_next_is_admin() to authenticated;
create table public.yunxiangpu_next_shared_recipes (
  recipe_id text primary key check (recipe_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  recipe jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint next_shared_recipe_valid check (
    (deleted and recipe is null) or
    (not deleted and recipe is not null and jsonb_typeof(recipe) = 'object'
      and recipe ? 'id' and recipe ? 'name'
      and jsonb_typeof(recipe->'name') = 'string'
      and recipe->>'id' = recipe_id
      and length(trim(recipe->>'name')) between 1 and 120
      and octet_length(recipe::text) <= 2097152)
  )
);
alter table public.yunxiangpu_next_shared_recipes enable row level security;
alter table public.yunxiangpu_next_shared_recipes force row level security;
revoke all on table public.yunxiangpu_next_shared_recipes from public, anon, authenticated;
grant select on table public.yunxiangpu_next_shared_recipes to anon, authenticated;
grant insert, update on table public.yunxiangpu_next_shared_recipes to authenticated;
create policy next_shared_public_read on public.yunxiangpu_next_shared_recipes
  for select to anon, authenticated using (true);
create policy next_shared_admin_insert on public.yunxiangpu_next_shared_recipes
  for insert to authenticated with check ((select public.yunxiangpu_next_is_admin()));
create policy next_shared_admin_update on public.yunxiangpu_next_shared_recipes
  for update to authenticated using ((select public.yunxiangpu_next_is_admin()))
  with check ((select public.yunxiangpu_next_is_admin()));
create function public.yunxiangpu_next_shared_touch() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.recipe_id <> old.recipe_id then
    raise exception 'Immutable recipe id' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger next_shared_touch before update on public.yunxiangpu_next_shared_recipes
for each row execute function public.yunxiangpu_next_shared_touch();
commit;
