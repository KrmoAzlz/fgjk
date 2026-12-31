AURA Website + Admin Console

Included:
- index.html: public AURA landing page (Arabic RTL)
- admin.html: private admin sign-in and release management at /admin.html
- styles.css / admin.css: public and admin styling
- script.js: mobile navigation
- supabase-config.js: project URL and browser-safe publishable key
- admin.js: Supabase Auth, admin verification, upload and release management
- download.js: reads the published release and creates a short-lived signed download URL

Supabase setup already expected:
- Private Storage bucket: aura-releases
- Tables: public.aura_admins and public.aura_releases
- RLS policies created in the previous setup steps
- Your Auth user inserted into public.aura_admins

REQUIRED SQL PATCH BEFORE USING THE ADMIN PANEL:
Run this in Supabase SQL Editor:

create policy "Admins can read own admin record"
on public.aura_admins
for select
to authenticated
using (user_id = (select auth.uid()));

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

Then deploy the contents of the aura-website folder as a Render Static Site:
- Publish Directory: . (if the repository root contains these files, use .)
- Build Command: leave empty
- Root Directory: the folder containing index.html

Open /admin.html to sign in with the Auth user added to aura_admins.
Public visitors can read only published release metadata and download only published files through expiring signed URLs. The bucket remains PRIVATE.

Security:
- supabase-config.js contains only the browser-safe publishable key. This key is intended to be public.
- NEVER put a Supabase secret key, service_role key, database password, or JWT signing key in website files or GitHub.
- Admin authorization is enforced by Supabase RLS and the aura_admins table, not merely by hiding the page.
- Upload limit in this interface is 50 MB to match the bucket limit configured for this project.
