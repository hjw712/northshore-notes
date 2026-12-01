// 北岸随笔 · 全站设置渲染
// 所有页面的文案与外观统一由 /api/settings 提供，HTML 内保留原始内容作为降级兜底。
(function () {
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  // 校验十六进制颜色，避免非法值污染 CSS 变量
  function isHexColor(value) {
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || '').trim());
  }

  // 依据主色调推导配套色，保证文字对比度与层级关系
  function derivePalette(hex) {
    const raw = hex.replace('#', '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    const num = parseInt(full, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return {
      rgb: `${r}, ${g}, ${b}`,
      soft: `rgba(${r}, ${g}, ${b}, 0.10)`,
      border: `rgba(${r}, ${g}, ${b}, 0.32)`,
    };
  }

  // 应用主题相关设置：CSS 变量、主题模式、favicon、首屏背景图
  function applyTheme(settings) {
    const root = document.documentElement;

    // 1. 主色调
    if (isHexColor(settings.accent_color)) {
      const accent = settings.accent_color.trim();
      const p = derivePalette(accent);
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-soft', p.soft);
      root.style.setProperty('--accent-border', p.border);
    }

    // 2. 主题模式：light / dark / auto
    const mode = settings.theme_mode || 'light';
    if (mode === 'auto') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      root.setAttribute('data-theme', mode === 'dark' ? 'dark' : 'light');
    }

    // 3. 首屏背景图
    const hero = (settings.hero_image || '').trim();
    if (hero) {
      root.style.setProperty('--hero-image', `url("${hero.replace(/"/g, '%22')}")`);
      document.body.classList.add('has-hero-image');
    } else {
      document.body.classList.remove('has-hero-image');
    }
  }

  // 应用 Logo 与 favicon
  function applyImages(settings) {
    const logo = (settings.logo_image || '').trim();
    const brand = document.querySelector('.brand');
    if (brand) {
      let img = brand.querySelector('.brand-logo');
      if (logo) {
        if (!img) {
          img = document.createElement('img');
          img.className = 'brand-logo';
          img.alt = '';
          brand.insertBefore(img, brand.firstChild);
        }
        img.src = logo;
        img.style.display = '';
      } else if (img) {
        img.style.display = 'none';
      }
    }

    const favicon = (settings.favicon_image || '').trim();
    if (favicon) {
      let link = document.querySelector('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = favicon;
    }
  }

  // 应用设置到 DOM
  function apply(settings) {
    if (!settings) return;

    // 缓存当前设置，供其他模块读取显示开关
    window.BlogSettings.current = settings;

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

    applyTheme(settings);
    applyImages(settings);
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

  window.BlogSettings = { load, apply, applyTheme };
})();
