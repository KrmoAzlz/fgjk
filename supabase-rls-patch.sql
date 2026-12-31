-- السماح للزوار بقراءة الإصدارات المنشورة فقط
alter table public.aura_releases enable row level security;

drop policy if exists "Public can read published releases" on public.aura_releases;
create policy "Public can read published releases"
on public.aura_releases
for select
to anon, authenticated
using (published = true);

-- التأكد من سياسة المديرين على aura_admins
alter table public.aura_admins enable row level security;

drop policy if exists "Admins can read own admin record" on public.aura_admins;
create policy "Admins can read own admin record"
on public.aura_admins
for select
to authenticated
using (user_id = (select auth.uid()));

-- التأكد من سياسة تحميل الملفات المنشورة من aura-releases (يبقى Private)
drop policy if exists "Public can download published AURA files" on storage.objects;
create policy "Public can download published AURA files"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'aura-releases'
  and exists (
    select 1 from public.aura_releases r
    where r.file_path = name and r.published = true
  )
);
