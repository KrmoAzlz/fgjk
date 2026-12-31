-- Public reads
grant usage on schema public to anon, authenticated;
grant select on table public.aura_releases to anon, authenticated;
grant select on table public.aura_admins to authenticated;
grant insert, update, delete on table public.aura_releases to authenticated;

alter table public.aura_releases enable row level security;
alter table public.aura_admins enable row level security;

drop policy if exists "Public can read published releases" on public.aura_releases;
create policy "Public can read published releases"
on public.aura_releases for select
to anon, authenticated
using (published = true);

-- Admin verification
drop policy if exists "Admins can read own admin record" on public.aura_admins;
create policy "Admins can read own admin record"
on public.aura_admins for select
to authenticated
using (user_id = (select auth.uid()));

create or replace function public.is_aura_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.aura_admins
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_aura_admin() from public;
grant execute on function public.is_aura_admin() to authenticated;

drop policy if exists "Admins can read all releases" on public.aura_releases;
create policy "Admins can read all releases"
on public.aura_releases for select
to authenticated
using (public.is_aura_admin());

-- Release management (authenticated admins only)
drop policy if exists "Admins can insert releases" on public.aura_releases;
create policy "Admins can insert releases"
on public.aura_releases for insert
to authenticated
with check (public.is_aura_admin());

drop policy if exists "Admins can update releases" on public.aura_releases;
create policy "Admins can update releases"
on public.aura_releases for update
to authenticated
using (public.is_aura_admin())
with check (public.is_aura_admin());

drop policy if exists "Admins can delete releases" on public.aura_releases;
create policy "Admins can delete releases"
on public.aura_releases for delete
to authenticated
using (public.is_aura_admin());

-- Keep the bucket private
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'aura-releases',
  'aura-releases',
  false,
  52428800,
  array['application/octet-stream', 'application/zip', 'application/x-msdownload']
)
on conflict (id) do update
set public = false,
    file_size_limit = 52428800,
    allowed_mime_types = array['application/octet-stream', 'application/zip', 'application/x-msdownload'];

-- Storage object access
drop policy if exists "Admins can upload AURA files" on storage.objects;
create policy "Admins can upload AURA files"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'aura-releases'
  and public.is_aura_admin()
);

drop policy if exists "Admins can update AURA files" on storage.objects;
create policy "Admins can update AURA files"
on storage.objects for update
to authenticated
using (
  bucket_id = 'aura-releases'
  and public.is_aura_admin()
)
with check (
  bucket_id = 'aura-releases'
  and public.is_aura_admin()
);

drop policy if exists "Admins can delete AURA files" on storage.objects;
create policy "Admins can delete AURA files"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'aura-releases'
  and public.is_aura_admin()
);

drop policy if exists "Public can download published AURA files" on storage.objects;
create policy "Public can download published AURA files"
on storage.objects for select
to anon, authenticated
using (
  bucket_id = 'aura-releases'
  and exists (
    select 1
    from public.aura_releases r
    where r.file_path = name
      and r.published = true
  )
);
