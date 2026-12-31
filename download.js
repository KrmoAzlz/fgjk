(() => {
  const status = document.getElementById('release-status');
  const versionLabel = document.getElementById('release-version');
  const button = document.getElementById('download-button');
  if (!status || !button) return;
  if (!window.supabase || !window.AURA_SUPABASE_URL || !window.AURA_SUPABASE_PUBLISHABLE_KEY) {
    status.textContent = 'تعذر تحميل إعدادات التنزيل. تواصل معنا عبر Discord.';
    return;
  }

  const client = window.supabase.createClient(window.AURA_SUPABASE_URL, window.AURA_SUPABASE_PUBLISHABLE_KEY);
  let release = null;
  let downloading = false;

  (async () => {
    const { data, error } = await client
      .from('aura_releases')
      .select('version,file_path,notes,created_at')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      status.textContent = 'لا يوجد إصدار متاح للتنزيل حاليًا. تواصل معنا عبر Discord.';
      button.hidden = true;
      return;
    }

    release = data;
    status.textContent = data.notes || 'أحدث إصدار من برنامج AURA لنظام Windows.';
    versionLabel.textContent = `الإصدار ${data.version}`;
    button.hidden = false;
  })();

  button.addEventListener('click', async (event) => {
    event.preventDefault();
    if (!release || downloading) return;

    downloading = true;
    button.setAttribute('aria-disabled', 'true');
    const old = button.innerHTML;
    button.textContent = 'جارٍ تجهيز رابط التنزيل...';

    const { data, error } = await client.storage
      .from('aura-releases')
      .createSignedUrl(release.file_path, 60);

    if (error || !data?.signedUrl) {
      status.textContent = 'تعذر تجهيز رابط التنزيل. حاول مجددًا أو تواصل عبر Discord.';
      button.innerHTML = old;
      button.removeAttribute('aria-disabled');
      downloading = false;
      return;
    }

    window.location.href = data.signedUrl;
    button.innerHTML = old;
    button.removeAttribute('aria-disabled');
    downloading = false;
  });
})();
