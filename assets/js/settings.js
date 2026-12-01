// 北岸随笔 · 全站设置渲染
// 所有页面的文案统一由 /api/settings 提供，HTML 内保留原始文案作为降级兜底。
(function () {
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  // 应用设置到 DOM
  function apply(settings) {
    if (!settings) return;

    // 纯文本节点：data-setting="key"
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const key = el.getAttribute('data-setting');
      if (has(settings, key)) el.textContent = settings[key];
    });

    // Markdown 节点：data-setting-md="key"
    document.querySelectorAll('[data-setting-md]').forEach((el) => {
      const key = el.getAttribute('data-setting-md');
      if (has(settings, key) && typeof window.renderMarkdown === 'function') {
        el.innerHTML = window.renderMarkdown(settings[key] || '');
      }
    });

    // 属性节点：data-setting-attr="content:site_meta_description"
    document.querySelectorAll('[data-setting-attr]').forEach((el) => {
      const spec = el.getAttribute('data-setting-attr') || '';
      const idx = spec.indexOf(':');
      if (idx < 0) return;
      const attr = spec.slice(0, idx);
      const key = spec.slice(idx + 1);
      if (has(settings, key)) el.setAttribute(attr, settings[key]);
    });

    // 浏览器标题：优先 site_title，其次由站点名拼装
    if (settings.site_title) {
      document.title = settings.site_title;
    } else if (settings.site_name) {
      document.title = settings.site_name;
    }
  }

  // 拉取并应用设置
  async function load() {
    try {
      const { settings } = await window.BlogAPI.apiGet('/settings');
      apply(settings);
      return settings;
    } catch (e) {
      // 设置接口不可用时保持 HTML 原始内容，不影响阅读
      return null;
    }
  }

  window.BlogSettings = { load, apply };
})();
