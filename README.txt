AURA Website + Admin Console

Included:
- index.html: public AURA landing page (Arabic RTL)
- admin.html: private admin sign-in and release management at /admin.html
- styles.css / admin.css: public and admin styling
- script.js: mobile navigation
- supabase-config.js: project URL and browser-safe publishable key
- admin.js: Supabase Auth, admin verification, upload and release management (with getOriginalFileName display cleanup)
- download.js: reads the published release and creates a short-lived signed download URL
- supabase-rls-patch.sql: SQL policies to allow public read of published releases and downloads from private bucket

Run supabase-rls-patch.sql in Supabase SQL Editor, then upload the website files to GitHub / Render.
