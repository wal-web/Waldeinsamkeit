-- Run in the project's SQL editor. Add the owner's Auth user ID to
-- reading_editors here in the dashboard after the account has been created.
create table if not exists public.reading_editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.reading_editors enable row level security;
revoke all on public.reading_editors from anon, authenticated;
grant select on public.reading_editors to authenticated;
drop policy if exists own_editor_record on public.reading_editors;
create policy own_editor_record on public.reading_editors for select
  to authenticated using (user_id = (select auth.uid()));

-- Store individual cell overrides so edits to separate cells never overwrite
-- each other. Original HTML rows keep their links and embedded translations.
create table if not exists public.reading_cells (
  library text not null check (library in ('lib0','lib1')),
  row_id text not null check (length(row_id) between 1 and 100),
  col smallint not null check (col between 0 and 10),
  value text not null check (length(value) <= 20000),
  primary key (library, row_id, col)
);
alter table public.reading_cells enable row level security;
revoke all on public.reading_cells from anon, authenticated;
grant select on public.reading_cells to anon, authenticated;
grant insert, update on public.reading_cells to authenticated;
drop policy if exists public_read on public.reading_cells;
create policy public_read on public.reading_cells for select using (true);
drop policy if exists editor_insert on public.reading_cells;
create policy editor_insert on public.reading_cells for insert to authenticated
with check (exists (select 1 from public.reading_editors where user_id = (select auth.uid())));
drop policy if exists editor_update on public.reading_cells;
create policy editor_update on public.reading_cells for update to authenticated
using (exists (select 1 from public.reading_editors where user_id = (select auth.uid())))
with check (exists (select 1 from public.reading_editors where user_id = (select auth.uid())));
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime'
                 and schemaname='public' and tablename='reading_cells') then
    alter publication supabase_realtime add table public.reading_cells;
  end if;
end $$;
