// 北岸随笔 · 管理后台逻辑
(function () {
  const $ = (id) => document.getElementById(id);
  const loginView = $('login-view');
  const adminView = $('admin-view');
  const editorView = $('editor-view');
  const settingsView = $('settings-view');

  function show(view) {
    [loginView, adminView, editorView, settingsView].forEach((v) => { v.style.display = 'none'; });
    view.style.display = 'block';
  }

  function msg(id, text, isError = false) {
    const el = $(id);
    el.textContent = text || '';
    el.className = isError ? 'form-error' : 'form-ok';
  }

  // 会话检查
  (async function () {
    try {
      await BlogAPI.apiGet('/admin/check');
      show(adminView);
      await loadPosts();
    } catch (e) {
      show(loginView);
    }
  })();

  // 登录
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

  // 退出
  $('logout-btn').addEventListener('click', async () => {
    try { await BlogAPI.apiPost('/auth/logout', {}); } catch (e) {}
    show(loginView);
  });

  // 文章列表
  async function loadPosts() {
    const box = $('post-table');
    box.innerHTML = '<div class="loading">正在加载…</div>';
    try {
      const { posts } = await BlogAPI.apiGet('/admin/posts');
      if (!posts.length) {
        box.innerHTML = '<p class="admin-hint">还没有文章，点击「新建文章」开始。</p>';
        return;
      }
      box.innerHTML = `
        <table class="post-table">
          <thead><tr><th>标题</th><th>分类</th><th>状态</th><th>浏览</th><th>日期</th><th>操作</th></tr></thead>
          <tbody>
            ${posts.map((p) => `
              <tr>
                <td><a href="/post.html?slug=${encodeURIComponent(p.slug)}" target="_blank">${window.escapeHtml(p.title)}</a></td>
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

  let editorPost = null;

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

  // ===== 站点设置 =====

  const settingInputs = () => document.querySelectorAll('[data-setting-key]');

  async function openSettings() {
    msg('settings-message', '');
    try {
      const { settings } = await BlogAPI.apiGet('/admin/settings');
      settingInputs().forEach((el) => {
        const key = el.getAttribute('data-setting-key');
        el.value = settings[key] !== undefined ? settings[key] : '';
      });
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

  $('settings-save').addEventListener('click', async () => {
    msg('settings-message', '');
    const payload = {};
    settingInputs().forEach((el) => {
      payload[el.getAttribute('data-setting-key')] = el.value;
    });
    try {
      await BlogAPI.apiPut('/admin/settings', { settings: payload });
      msg('settings-message', '设置已保存，刷新前台页面即可看到效果。');
      const { settings } = await BlogAPI.apiGet('/admin/settings');
      if (window.BlogSettings) window.BlogSettings.apply(settings);
    } catch (err) {
      msg('settings-message', '保存失败：' + window.escapeHtml(err.message), true);
    }
  });

  $('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    $('settings-save').click();
  });
})();
