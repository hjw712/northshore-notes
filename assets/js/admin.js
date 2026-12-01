// 北岸随笔 · 管理后台逻辑
(function () {
  const $ = (id) => document.getElementById(id);
  const loginView = $('login-view');
  const adminView = $('admin-view');
  const editorView = $('editor-view');
  const settingsView = $('settings-view');
  const mediaView = $('media-view');

  // 运行时状态
  let editorPost = null;
  let settingsBaseline = {};   // 打开设置面板时的值，用于计算「变更项」
  let settingsDefaults = {};   // 服务端默认值，用于「恢复默认」
  let mediaCache = [];
  let mediaFilter = 'all';     // 媒体库筛选：all | image | video
  let pickerMode = 'image';    // 选择器用途：image（封面/Logo） | video（插入正文）

  function show(view) {
    [loginView, adminView, editorView, settingsView, mediaView].forEach((v) => {
      if (v) v.style.display = 'none';
    });
    if (view) view.style.display = 'block';
  }

  function msg(id, text, isError = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = isError ? 'form-error' : 'form-ok';
  }

  // ========== 会话 ==========

  // 应用站点设置（品牌名、页脚文案），并保留后台标题前缀
  (async function () {
    try {
      const settings = await window.BlogSettings.load();
      if (settings && settings.site_name) {
        document.title = '管理后台 · ' + settings.site_name;
      }
    } catch (e) {
      // 设置加载失败时保留 HTML 原始内容
    }
  })();

  (async function () {
    try {
      await BlogAPI.apiGet('/admin/check');
      show(adminView);
      await loadPosts();
    } catch (e) {
      show(loginView);
    }
  })();

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    msg('login-error', '');
    try {
      await BlogAPI.apiPost('/auth/login', { password: $('password').value });
      $('password').value = '';
      show(adminView);
      await loadPosts();
    } catch (err) {
      msg('login-error', err.message, true);
    }
  });

  $('logout-btn').addEventListener('click', async () => {
    try { await BlogAPI.apiPost('/auth/logout', {}); } catch (e) {}
    show(loginView);
  });

  // ========== 文章列表 ==========

  async function loadPosts() {
    const box = $('post-table');
    box.innerHTML = '<div class="loading">正在加载…</div>';
    try {
      const { posts } = await BlogAPI.apiGet('/admin/posts');
      const countEl = $('post-count');
      if (countEl) countEl.textContent = String(posts.length);
      if (!posts.length) {
        box.innerHTML = '<div class="empty-state">还没有文章，点击「新建文章」开始。</div>';
        return;
      }
      box.innerHTML = `
        <table class="post-table">
          <thead><tr><th>标题</th><th>分类</th><th>状态</th><th>浏览</th><th>日期</th><th>操作</th></tr></thead>
          <tbody>
            ${posts.map((p) => `
              <tr>
                <td>
                  <a href="/post.html?slug=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">${window.escapeHtml(p.title)}</a>
                  ${p.coverImage ? '<span class="cover-dot" title="含封面图"></span>' : ''}
                </td>
                <td>${window.escapeHtml(p.category)}</td>
                <td><span class="badge ${p.published ? 'badge-on' : 'badge-off'}">${p.published ? '已发布' : '草稿'}</span></td>
                <td>${p.views}</td>
                <td>${window.formatDate(p.createdAt)}</td>
                <td><button class="btn btn-sm edit-btn" data-id="${p.id}">编辑</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      box.querySelectorAll('.edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => openEditor(Number(btn.dataset.id)));
      });
    } catch (err) {
      box.innerHTML = '<p class="form-error">加载失败：' + window.escapeHtml(err.message) + '</p>';
    }
  }

  // ========== 文章编辑器 ==========

  async function openEditor(id) {
    msg('editor-error', '');
    try {
      const { posts } = await BlogAPI.apiGet('/admin/posts');
      const p = id ? posts.find((x) => x.id === id) : null;
      editorPost = p || null;
      $('editor-title').textContent = p ? '编辑文章' : '新建文章';
      $('f-id').value = p ? p.id : '';
      $('f-title').value = p ? p.title : '';
      $('f-slug').value = p ? p.slug : '';
      $('f-excerpt').value = p ? p.excerpt : '';
      $('f-category').value = p ? p.category : '';
      $('f-tags').value = p ? (p.tags || []).join(', ') : '';
      $('f-readtime').value = p ? p.readTime : 5;
      $('f-published').checked = p ? p.published : true;
      $('f-content').value = p ? p.content : '';
      $('f-cover').value = p ? (p.coverImage || '') : '';
      updateCoverPreview();
      $('delete-btn').style.display = p ? 'inline-block' : 'none';
      show(editorView);
    } catch (err) {
      msg('admin-message', err.message, true);
    }
  }

  $('new-btn').addEventListener('click', () => openEditor(null));
  $('editor-back').addEventListener('click', () => { show(adminView); loadPosts(); });

  $('editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    msg('editor-error', '');
    const body = {
      title: $('f-title').value.trim(),
      slug: $('f-slug').value.trim(),
      excerpt: $('f-excerpt').value.trim(),
      content: $('f-content').value,
      category: $('f-category').value.trim() || '随笔',
      tags: $('f-tags').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
      readTime: Number($('f-readtime').value) || 5,
      published: $('f-published').checked,
      coverImage: $('f-cover').value.trim(),
    };
    if (!body.title || !body.slug) { msg('editor-error', '标题与 Slug 不能为空', true); return; }
    try {
      if (editorPost) await BlogAPI.apiPut('/admin/posts/' + editorPost.id, body);
      else await BlogAPI.apiPost('/admin/posts', body);
      show(adminView);
      await loadPosts();
      msg('admin-message', '保存成功');
    } catch (err) {
      msg('editor-error', err.message, true);
    }
  });

  $('delete-btn').addEventListener('click', async () => {
    if (!editorPost) return;
    if (!confirm('确定删除这篇文章吗？此操作不可撤销。')) return;
    try {
      await BlogAPI.apiDelete('/admin/posts/' + editorPost.id);
      show(adminView);
      await loadPosts();
      msg('admin-message', '已删除');
    } catch (err) {
      msg('editor-error', err.message, true);
    }
  });

  // ========== 封面图 ==========

  function updateCoverPreview() {
    const url = $('f-cover').value.trim();
    const box = $('cover-preview');
    if (url) {
      box.innerHTML = `<img src="${window.escapeHtml(url)}" alt="封面预览">`;
      box.style.display = 'block';
    } else {
      box.innerHTML = '<span class="cover-empty">未设置封面图</span>';
      box.style.display = 'flex';
    }
  }

  $('f-cover').addEventListener('input', updateCoverPreview);
  $('cover-clear').addEventListener('click', () => {
    $('f-cover').value = '';
    updateCoverPreview();
  });

  // 从媒体库选图 → 填入指定输入框
  function pickImage(targetInputId) {
    openPicker((item) => {
      const input = $(targetInputId);
      input.value = item.url;
      input.dispatchEvent(new Event('input'));
      msg('admin-message', '已选择图片：' + item.filename);
    }, 'image');
  }

  $('cover-pick').addEventListener('click', () => pickImage('f-cover'));

  // 正文插入图片
  $('content-insert-image').addEventListener('click', () => {
    openPicker((item) => {
      const ta = $('f-content');
      const alt = (item.filename || '图片').replace(/\.[^.]+$/, '');
      const snippet = `![${alt}](${item.url})`;
      insertAtCursor(ta, snippet);
    }, 'image');
  });

  // 正文插入视频：生成 !video[说明](地址) 标记
  $('content-insert-video').addEventListener('click', () => {
    openPicker((item) => {
      const ta = $('f-content');
      const alt = (item.filename || '视频').replace(/\.[^.]+$/, '');
      const snippet = `!video[${alt}](${item.url})`;
      insertAtCursor(ta, snippet);
    }, 'video');
  });

  /**
   * 在 textarea 光标处插入文本。
   * 若没有焦点或光标位置不可用，则追加到末尾。
   */
  function insertAtCursor(ta, snippet) {
    if (!ta) return;
    const start = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
    const end = ta.selectionEnd != null ? ta.selectionEnd : start;
    ta.value = ta.value.slice(0, start) + snippet + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + snippet.length;
  }

  // ========== 媒体库 ==========

  /** 媒体类型：兼容旧数据（无 kind 字段时按 content_type 推断） */
  function mediaKind(m) {
    if (m.kind) return m.kind;
    return String(m.contentType || '').indexOf('video/') === 0 ? 'video' : 'image';
  }

  /** 秒 → mm:ss */
  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  async function loadMedia() {
    const box = $('media-grid');
    box.innerHTML = '<div class="loading">正在加载…</div>';
    try {
      const { media } = await BlogAPI.apiGet('/admin/media');
      mediaCache = media || [];
      renderMedia();
    } catch (err) {
      box.innerHTML = '<p class="form-error">加载失败：' + window.escapeHtml(err.message) + '</p>';
    }
  }

  function renderMedia() {
    const box = $('media-grid');
    const list = mediaCache.filter((m) => mediaFilter === 'all' || mediaKind(m) === mediaFilter);

    // 更新筛选按钮的选中态
    document.querySelectorAll('[data-media-filter]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-media-filter') === mediaFilter);
    });

    if (!mediaCache.length) {
      box.innerHTML = '<div class="empty-state">还没有上传任何文件。</div>';
      return;
    }
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">该分类下暂无文件。</div>';
      return;
    }

    box.innerHTML = list.map((m) => {
      const kind = mediaKind(m);
      const isVideo = kind === 'video';
      const dur = formatDuration(m.duration);
      const preview = isVideo
        ? `<video class="media-thumb" src="${window.escapeHtml(m.url)}" preload="metadata" muted playsinline></video>`
        : `<img src="${window.escapeHtml(m.url)}" alt="${window.escapeHtml(m.filename)}" loading="lazy">`;
      const badge = isVideo
        ? `<span class="media-badge is-video">视频${dur ? ' · ' + dur : ''}</span>`
        : '<span class="media-badge">图片</span>';
      const useLabel = isVideo ? '插入视频' : '插入图片';
      return `
        <figure class="media-item${isVideo ? ' is-video' : ''}" data-url="${window.escapeHtml(m.url)}" data-id="${m.id}" data-kind="${kind}">
          <div class="media-thumb-box">
            ${preview}
            ${badge}
          </div>
          <figcaption>
            <span class="media-name" title="${window.escapeHtml(m.filename)}">${window.escapeHtml(m.filename || '未命名')}</span>
            <span class="media-size">${formatBytes(m.size)}</span>
          </figcaption>
          <div class="media-actions">
            <button class="btn btn-sm act-copy">复制链接</button>
            <button class="btn btn-sm act-use">${useLabel}</button>
            <button class="btn btn-sm btn-danger act-del">删除</button>
          </div>
        </figure>
      `;
    }).join('');

    // 视频缩略图跳到第 1 秒再暂停，避开首帧的黑场，
    // 否则列表里只会看到一个空白的深色块。
    box.querySelectorAll('video.media-thumb').forEach((v) => {
      const seek = () => {
        try {
          v.currentTime = Math.min(1, (v.duration || 2) / 3);
        } catch (e) {
          // 某些浏览器对未就绪的 video 设 currentTime 会抛错，忽略即可
        }
      };
      if (v.readyState >= 1) seek();
      else v.addEventListener('loadedmetadata', seek, { once: true });
    });
  }

  // 媒体库类型筛选
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-media-filter]');
    if (!btn) return;
    mediaFilter = btn.getAttribute('data-media-filter');
    renderMedia();
  });

  function formatBytes(n) {
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  async function openMedia() {
    msg('media-message', '');
    show(mediaView);
    await loadMedia();
  }

  $('media-btn').addEventListener('click', openMedia);
  $('media-back').addEventListener('click', () => { show(adminView); loadPosts(); });

  // 上传：支持点击选择与拖拽
  async function uploadFiles(files) {
    if (!files || !files.length) return;
    const list = Array.from(files);
    msg('media-message', '正在上传 0/' + list.length + '…');
    let ok = 0;
    for (const file of list) {
      try {
        // 视频需要先读出时长与画面尺寸，一并提交给服务端入库
        const extra = {};
        if (String(file.type || '').indexOf('video/') === 0) {
          const meta = await probeVideo(file);
          if (meta.duration) extra.duration = String(Math.round(meta.duration));
        }
        await BlogAPI.apiUpload('/admin/upload', file, 'file', extra);
        ok++;
      } catch (e) {
        msg('media-message', '「' + file.name + '」上传失败：' + e.message, true);
        return;
      }
      msg('media-message', '正在上传 ' + ok + '/' + list.length + '…');
    }
    msg('media-message', '上传完成，共 ' + ok + ' 个文件。');
    await loadMedia();
  }

  /**
   * 读取本地视频的时长与尺寸。
   * 用一个离屏 <video> 元素加载 blob URL，拿到 metadata 后立即释放。
   */
  function probeVideo(file) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(v);
      };
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.onloadedmetadata = () => done({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
      v.onerror = () => done({ duration: 0, width: 0, height: 0 });
      // 某些容器（如部分 mov）读不到时长，5 秒后按 0 处理，不阻塞上传
      setTimeout(() => done({ duration: 0, width: 0, height: 0 }), 5000);
      v.src = url;
    });
  }

  $('media-file').addEventListener('change', (e) => {
    uploadFiles(e.target.files);
    e.target.value = '';
  });

  $('media-pick-file').addEventListener('click', () => $('media-file').click());
  $('picker-upload-btn').addEventListener('click', () => $('picker-upload').click());

  const drop = $('media-drop');
  ['dragenter', 'dragover'].forEach((ev) =>
    drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragging'); })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('dragging'); })
  );
  drop.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files) uploadFiles(e.dataTransfer.files);
  });

  // 媒体库操作
  $('media-grid').addEventListener('click', async (e) => {
    const item = e.target.closest('.media-item');
    if (!item) return;
    const url = item.getAttribute('data-url');
    const id = Number(item.getAttribute('data-id'));
    const media = mediaCache.find((m) => m.id === id) || { url, filename: '' };

    if (e.target.classList.contains('act-copy')) {
      try {
        await navigator.clipboard.writeText(url);
        msg('media-message', '链接已复制：' + url);
      } catch (err) {
        window.prompt('复制下面的链接：', url);
      }
      return;
    }
    if (e.target.classList.contains('act-use')) {
      const ta = $('f-content');
      const isVideo = mediaKind(media) === 'video';
      const alt = (media.filename || (isVideo ? '视频' : '图片')).replace(/\.[^.]+$/, '');
      const snippet = isVideo ? `!video[${alt}](${url})` : `![${alt}](${url})`;
      if (ta && ta.offsetParent !== null) {
        insertAtCursor(ta, snippet);
        msg('media-message', '已插入' + (isVideo ? '视频' : '图片') + '标记到正文。');
      } else {
        await copyToClipboard(snippet);
        msg('media-message', '已复制' + (isVideo ? '视频' : '图片') + '标记到剪贴板。');
      }
      return;
    }
    if (e.target.classList.contains('act-del')) {
      if (!confirm('确定删除这个文件吗？引用它的位置将无法显示。')) return;
      try {
        await BlogAPI.apiDelete('/admin/media/' + id);
        msg('media-message', '已删除');
        await loadMedia();
      } catch (err) {
        msg('media-message', '删除失败：' + err.message, true);
      }
    }
  });

  async function copyToClipboard(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) {}
  }

  // ========== 媒体选择器（弹窗） ==========

  let pickerCallback = null;

  /**
   * 打开选择器。
   * mode = 'image' 时只显示图片（用于封面 / Logo / 图标）；
   * mode = 'video' 时只显示视频（用于插入正文）。
   */
  function openPicker(cb, mode = 'image') {
    pickerCallback = cb;
    pickerMode = mode;
    const isVideo = mode === 'video';
    $('picker-title').textContent = isVideo ? '选择视频' : '选择图片';
    $('picker-upload').accept = isVideo ? 'video/*' : 'image/*';
    $('picker-upload-btn').textContent = isVideo ? '上传新视频' : '上传新图片';
    $('picker').style.display = 'flex';
    loadPickerMedia();
  }

  function closePicker() {
    $('picker').style.display = 'none';
    pickerCallback = null;
  }

  $('picker-close').addEventListener('click', closePicker);
  $('picker').addEventListener('click', (e) => {
    if (e.target === $('picker')) closePicker();
  });

  async function loadPickerMedia() {
    const box = $('picker-grid');
    box.innerHTML = '<div class="loading">正在加载…</div>';
    try {
      const { media } = await BlogAPI.apiGet('/admin/media');
      const wantVideo = pickerMode === 'video';
      const list = (media || []).filter((m) => (mediaKind(m) === 'video') === wantVideo);
      if (!list.length) {
        box.innerHTML = `<div class="empty-state">${wantVideo ? '媒体库还没有视频，请先上传。' : '媒体库还没有图片，请先上传。'}</div>`;
        return;
      }
      box.innerHTML = list.map((m) => {
        const kind = mediaKind(m);
        const thumb = kind === 'video'
          ? `<video class="picker-thumb" src="${window.escapeHtml(m.url)}" preload="metadata" muted playsinline></video>`
          : `<img src="${window.escapeHtml(m.url)}" alt="${window.escapeHtml(m.filename)}" loading="lazy">`;
        const dur = formatDuration(m.duration);
        const label = window.escapeHtml(m.filename || '未命名') + (dur ? ' · ' + dur : '');
        return `
          <button type="button" class="picker-item" data-url="${window.escapeHtml(m.url)}" data-name="${window.escapeHtml(m.filename)}">
            ${thumb}
            <span>${label}</span>
          </button>
        `;
      }).join('');

      // 与媒体库一致：跳到第 1 秒避开黑场首帧
      box.querySelectorAll('video.picker-thumb').forEach((v) => {
        const seek = () => {
          try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) {}
        };
        if (v.readyState >= 1) seek();
        else v.addEventListener('loadedmetadata', seek, { once: true });
      });
    } catch (err) {
      box.innerHTML = '<p class="form-error">加载失败：' + window.escapeHtml(err.message) + '</p>';
    }
  }

  $('picker-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('.picker-item');
    if (!btn || !pickerCallback) return;
    pickerCallback({
      url: btn.getAttribute('data-url'),
      filename: btn.getAttribute('data-name'),
    });
    closePicker();
  });

  // 上传后立即在选择器中可用
  $('picker-upload').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const extra = {};
      if (String(file.type || '').indexOf('video/') === 0) {
        const meta = await probeVideo(file);
        if (meta.duration) extra.duration = String(Math.round(meta.duration));
      }
      const { media } = await BlogAPI.apiUpload('/admin/upload', file, 'file', extra);
      await loadPickerMedia();
      if (pickerCallback) {
        pickerCallback(media);
        closePicker();
      }
    } catch (err) {
      msg('admin-message', '上传失败：' + err.message, true);
    }
  });

  // ========== 站点设置 ==========

  const settingInputs = () => document.querySelectorAll('[data-setting-key]');

  async function openSettings() {
    msg('settings-message', '');
    try {
      const data = await BlogAPI.apiGet('/admin/settings');
      settingsBaseline = { ...(data.settings || {}) };
      settingsDefaults = { ...(data.defaults || {}) };
      settingInputs().forEach((el) => {
        const key = el.getAttribute('data-setting-key');
        el.value = settingsBaseline[key] !== undefined ? settingsBaseline[key] : '';
      });
      renderSettingControls();
      show(settingsView);
    } catch (err) {
      msg('admin-message', '设置加载失败：' + window.escapeHtml(err.message), true);
    }
  }

  $('settings-btn').addEventListener('click', openSettings);

  $('settings-back').addEventListener('click', () => {
    show(adminView);
    loadPosts();
  });

  // 渲染「恢复默认」按钮与变更计数
  function renderSettingControls() {
    const changed = getChangedSettings();
    const badge = $('settings-changed');
    if (badge) {
      badge.textContent = changed.length ? changed.length + ' 项待保存' : '没有改动';
      badge.className = 'settings-changed' + (changed.length ? ' is-dirty' : '');
    }
    document.querySelectorAll('[data-reset-key]').forEach((btn) => {
      const key = btn.getAttribute('data-reset-key');
      const input = document.querySelector('[data-setting-key="' + key + '"]');
      btn.disabled = !input || input.value === (settingsDefaults[key] || '');
    });

    // 主题色取色器与文本框保持一致
    const accentText = document.querySelector('[data-setting-key="accent_color"]');
    const accentSwatch = $('accent-color-picker');
    if (accentText && accentSwatch && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test((accentText.value || '').trim())) {
      accentSwatch.value = accentText.value.trim();
    }

    renderThemeLocalState();
  }

  /**
   * 展示「本机主题」状态。
   * 站点设置只是默认主题；访客在页面右上角切换过之后，本机选择优先级更高，
   * 因此这里需要把状态显式暴露出来，并提供清除入口。
   */
  function renderThemeLocalState() {
    const stateEl = $('theme-local-state');
    const clearBtn = $('theme-local-clear');
    if (!stateEl || !clearBtn || !window.Theme) return;

    const userMode = window.Theme.readUserMode();
    if (userMode) {
      const label = window.Theme.MODE_LABELS[userMode] || userMode;
      stateEl.textContent = '本机主题：' + label + '（优先于站点设置）';
      stateEl.className = 'theme-local-state is-user';
      clearBtn.hidden = false;
    } else {
      stateEl.textContent = '本机主题：跟随站点设置';
      stateEl.className = 'theme-local-state';
      clearBtn.hidden = true;
    }
  }

  /** 只提交「与打开面板时不同」的项，避免把默认值写死进数据库 */
  function getChangedSettings() {
    const payload = {};
    const changed = [];
    settingInputs().forEach((el) => {
      const key = el.getAttribute('data-setting-key');
      const now = el.value;
      const before = settingsBaseline[key] !== undefined ? settingsBaseline[key] : '';
      if (now !== before) {
        payload[key] = now;
        changed.push(key);
      }
    });
    return { payload, changed };
  }

  settingInputs().forEach((el) => {
    el.addEventListener('input', renderSettingControls);
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-reset-key]');
    if (!btn) return;
    const key = btn.getAttribute('data-reset-key');
    const input = document.querySelector('[data-setting-key="' + key + '"]');
    if (input) {
      input.value = settingsDefaults[key] || '';
      input.dispatchEvent(new Event('input'));
    }
  });

  // 清除本机的主题选择，回到「跟随站点设置」
  $('theme-local-clear').addEventListener('click', () => {
    if (!window.Theme) return;
    window.Theme.clearUserMode();
    renderThemeLocalState();
    msg('settings-message', '已清除本机主题选择，现在跟随站点设置。');
  });

  $('settings-save').addEventListener('click', async () => {
    msg('settings-message', '');
    const { payload, changed } = getChangedSettings();
    if (!changed.length) {
      msg('settings-message', '没有检测到改动。');
      return;
    }
    try {
      await BlogAPI.apiPut('/admin/settings', { settings: payload });
      msg('settings-message', '已保存 ' + changed.length + ' 项设置，刷新前台页面即可看到效果。');
      const { settings } = await BlogAPI.apiGet('/admin/settings');
      settingsBaseline = { ...settings };
      settingInputs().forEach((el) => {
        const key = el.getAttribute('data-setting-key');
        el.value = settingsBaseline[key] !== undefined ? settingsBaseline[key] : '';
      });
      renderSettingControls();
      // 站点主题模式变更时，同时清除本机的主题选择，
      // 否则本机显式选择优先级更高，会遮蔽掉刚改好的站点默认主题。
      if (changed.indexOf('theme_mode') >= 0 && window.Theme) {
        window.Theme.clearUserMode();
        renderThemeLocalState();
      }
      if (window.BlogSettings) window.BlogSettings.apply(settings);
    } catch (err) {
      msg('settings-message', '保存失败：' + window.escapeHtml(err.message), true);
    }
  });

  $('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    $('settings-save').click();
  });

  // 图片类设置项：选择 / 清除
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-image]');
    if (!btn) return;
    const key = btn.getAttribute('data-pick-image');
    openPicker((item) => {
      const input = document.querySelector('[data-setting-key="' + key + '"]');
      if (input) {
        input.value = item.url;
        input.dispatchEvent(new Event('input'));
        msg('settings-message', '已选择图片：' + (item.filename || item.url));
      }
    }, 'image');
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-clear-image]');
    if (!btn) return;
    const key = btn.getAttribute('data-clear-image');
    const input = document.querySelector('[data-setting-key="' + key + '"]');
    if (input) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
  });

  // 主题色选择器：与文本框双向绑定
  const accentInput = document.querySelector('[data-setting-key="accent_color"]');
  const accentPicker = $('accent-color-picker');
  if (accentInput && accentPicker) {
    accentInput.addEventListener('input', () => {
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(accentInput.value.trim())) {
        accentPicker.value = accentInput.value.trim();
      }
    });
    accentPicker.addEventListener('input', () => {
      accentInput.value = accentPicker.value;
      accentInput.dispatchEvent(new Event('input'));
    });
  }
})();
