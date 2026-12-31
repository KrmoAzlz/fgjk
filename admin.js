
(() => {
  const $ = (id) => document.getElementById(id);

  if (
    !window.supabase ||
    !window.AURA_SUPABASE_URL ||
    !window.AURA_SUPABASE_PUBLISHABLE_KEY
  ) {
    console.error('AURA: Supabase configuration is missing.');
    return;
  }

  const db = window.supabase.createClient(
    window.AURA_SUPABASE_URL,
    window.AURA_SUPABASE_PUBLISHABLE_KEY
  );

  const loginPanel = $('login-panel');
  const dashboard = $('dashboard');
  const loginMessage = $('login-message');
  const uploadMessage = $('upload-message');

  const setMessage = (el, message, type = '') => {
    if (!el) return;
    el.textContent = message;
    el.className = `form-message ${type}`;
  };

  const escapeText = (value) => String(value ?? '');

  // استخراج اسم الملف وتنظيفه للعرض
  function getOriginalFileName(filePath) {
    const storedName = String(filePath || '').split('/').pop();

    return storedName
      .replace(/^\d+-/, '')
      .replace(/\s*\(\d+\)(?=\.[^.]+$)/, '')
      .replace(/\.[^.]+$/, '');
  }

  let currentUser = null;

  // التحقق من صلاحية المدير
  async function verifyAdmin(user) {
    const { data, error } = await db
      .from('aura_admins')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.error('AURA Admin Verification Error:', error);

      setMessage(
        loginMessage,
        `خطأ التحقق من صلاحية المدير: ${error.message} (Code: ${error.code})`,
        'error'
      );

      return false;
    }

    if (!data) {
      setMessage(
        loginMessage,
        'الحساب غير موجود في قائمة مديري AURA.',
        'error'
      );

      return false;
    }

    currentUser = user;

    loginPanel.hidden = true;
    dashboard.hidden = false;

    $('admin-email').textContent = user.email || '';

    await loadReleases();

    return true;
  }

  // فحص الجلسة عند فتح لوحة الإدارة
  async function boot() {
    const {
      data: { session },
      error
    } = await db.auth.getSession();

    if (error) {
      console.error('AURA Session Error:', error);
      setMessage(loginMessage, error.message, 'error');
      return;
    }

    if (session?.user) {
      const ok = await verifyAdmin(session.user);

      if (!ok) {
        await db.auth.signOut();
        loginPanel.hidden = false;
        dashboard.hidden = true;
      }
    }
  }

  // تسجيل الدخول
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    setMessage(loginMessage, 'جارٍ تسجيل الدخول...');

    const { data, error } = await db.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value
    });

    if (error) {
      console.error('AURA Login Error:', error);

      setMessage(
        loginMessage,
        `تعذر تسجيل الدخول: ${error.message}`,
        'error'
      );

      return;
    }

    const ok = await verifyAdmin(data.user);

    if (!ok) {
      await db.auth.signOut();
      currentUser = null;

      loginPanel.hidden = false;
      dashboard.hidden = true;
    }
  });

  // تسجيل الخروج
  $('logout-button').addEventListener('click', async () => {
    await db.auth.signOut();

    currentUser = null;

    dashboard.hidden = true;
    loginPanel.hidden = false;

    $('password').value = '';
  });

  // رفع إصدار جديد
  $('release-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!currentUser) return;

    const file = $('release-file').files[0];
    const version = $('version').value.trim();

    if (!file || !version) return;

    if (!/\.(exe|zip)$/i.test(file.name)) {
      setMessage(
        uploadMessage,
        'اختر ملف EXE أو ZIP فقط.',
        'error'
      );
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setMessage(
        uploadMessage,
        'حجم الملف يتجاوز 50 MB.',
        'error'
      );
      return;
    }

    const safeVersion = version.replace(
      /[^a-zA-Z0-9._-]/g,
      '-'
    );

    const path =
      `${safeVersion}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    const button = $('upload-button');

    button.disabled = true;
    button.textContent = 'جارٍ رفع الملف...';

    setMessage(
      uploadMessage,
      'يتم رفع الملف إلى التخزين الخاص...'
    );

    const { error: storageError } = await db
      .storage
      .from('aura-releases')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.name.toLowerCase().endsWith('.zip')
          ? 'application/zip'
          : 'application/octet-stream'
      });

    if (storageError) {
      setMessage(
        uploadMessage,
        `فشل رفع الملف: ${storageError.message}`,
        'error'
      );

      button.disabled = false;
      button.innerHTML = 'رفع وحفظ الإصدار <span>↑</span>';

      return;
    }

    const {
      data: row,
      error: insertError
    } = await db
      .from('aura_releases')
      .insert({
        version,
        file_path: path,
        notes: $('notes').value.trim(),
        published: false
      })
      .select('id')
      .single();

    if (insertError) {
      await db
        .storage
        .from('aura-releases')
        .remove([path]);

      setMessage(
        uploadMessage,
        `تم رفع الملف لكن تعذر حفظ بيانات الإصدار: ${insertError.message}`,
        'error'
      );

      button.disabled = false;
      button.innerHTML = 'رفع وحفظ الإصدار <span>↑</span>';

      return;
    }

    if ($('publish-now').checked) {
      const { error: unpublishError } = await db
        .from('aura_releases')
        .update({ published: false })
        .eq('published', true);

      const { error: publishError } = await db
        .from('aura_releases')
        .update({ published: true })
        .eq('id', row.id);

      if (unpublishError || publishError) {
        setMessage(
          uploadMessage,
          'تم رفع الإصدار، لكن تعذر إتمام النشر. راجع القائمة وحاول النشر يدويًا.',
          'error'
        );
      } else {
        setMessage(
          uploadMessage,
          'تم رفع الإصدار ونشره. زر التنزيل بالموقع سيعرض النسخة الجديدة.',
          'success'
        );
      }
    } else {
      setMessage(
        uploadMessage,
        'تم رفع الإصدار وحفظه كمسودة.',
        'success'
      );
    }

    $('release-form').reset();
    $('publish-now').checked = true;

    await loadReleases();

    button.disabled = false;
    button.innerHTML = 'رفع وحفظ الإصدار <span>↑</span>';
  });

  // تحميل قائمة الإصدارات
  async function loadReleases() {
    const list = $('release-list');

    list.replaceChildren();

    const {
      data,
      error
    } = await db
      .from('aura_releases')
      .select('id,version,file_path,notes,published,created_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('AURA Load Releases Error:', error);
      list.textContent =
        `تعذر تحميل الإصدارات: ${error.message}`;
      return;
    }

    if (!data?.length) {
      list.textContent =
        'لا توجد إصدارات حتى الآن. ارفع أول نسخة من النموذج أعلاه.';
      return;
    }

    data.forEach((r) => {
      const item = document.createElement('article');
      item.className = 'release-item';

      const info = document.createElement('div');
      info.className = 'release-info';

      const title = document.createElement('strong');
      title.textContent = `AURA ${escapeText(r.version)}`;

      // عرض اسم نظيف بدون الرقم أو (1) أو الامتداد
      const originalFileName = getOriginalFileName(r.file_path);

      const meta = document.createElement('small');
      meta.textContent =
        `${new Date(r.created_at).toLocaleString('ar')} · ${originalFileName}`;

      const notes = document.createElement('div');
      notes.className = 'release-notes';
      notes.textContent = escapeText(r.notes);

      info.append(title, meta, notes);

      const status = document.createElement('span');
      status.className =
        `release-status ${r.published ? 'live' : ''}`;

      status.textContent = r.published ? 'منشور' : 'مسودة';

      const actions = document.createElement('div');
      actions.className = 'release-actions';

      const toggle = document.createElement('button');
      toggle.className = 'small-action';
      toggle.textContent = r.published
        ? 'إلغاء النشر'
        : 'نشر الإصدار';

      toggle.addEventListener('click', () => {
        setPublished(r.id, !r.published);
      });

      const remove = document.createElement('button');
      remove.className = 'small-action danger';
      remove.textContent = 'حذف';

      remove.addEventListener('click', () => {
        deleteRelease(r);
      });

      actions.append(toggle, remove);
      item.append(info, status, actions);
      list.append(item);
    });
  }

  // نشر أو إلغاء نشر إصدار
  async function setPublished(id, publish) {
    if (publish) {
      const { error: first } = await db
        .from('aura_releases')
        .update({ published: false })
        .eq('published', true);

      if (first) {
        alert(`تعذر إلغاء نشر الإصدار الحالي: ${first.message}`);
        return;
      }
    }

    const { error } = await db
      .from('aura_releases')
      .update({ published: publish })
      .eq('id', id);

    if (error) {
      alert(`تعذر تحديث حالة الإصدار: ${error.message}`);
    }

    await loadReleases();
  }

  // حذف إصدار وملفه
  async function deleteRelease(r) {
    if (!confirm(`حذف الإصدار ${r.version} نهائيًا؟`)) {
      return;
    }

    const { error } = await db
      .from('aura_releases')
      .delete()
      .eq('id', r.id);

    if (error) {
      alert(`تعذر حذف بيانات الإصدار: ${error.message}`);
      return;
    }

    const { error: storageError } = await db
      .storage
      .from('aura-releases')
      .remove([r.file_path]);

    if (storageError) {
      alert(
        'حُذفت بيانات الإصدار، لكن تعذر حذف الملف من التخزين.'
      );
    }

    await loadReleases();
  }

  // تحديث قائمة الإصدارات
  $('refresh-button').addEventListener('click', loadReleases);

  // مراقبة تغيّر جلسة المستخدم
  db.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      currentUser = null;
      dashboard.hidden = true;
      loginPanel.hidden = false;
    }
  });

  // تشغيل لوحة الإدارة
  boot();

})();
