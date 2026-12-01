// 北岸随笔 · 页面骨架
// 各页面 HTML 只写 <main> 内容，头部 / 侧边抽屉 / 页脚 / 返回顶部
// 由本模块统一注入，避免 7 个页面重复维护同一份导航与页脚。
(function () {
  'use strict';

  const ICONS = window.ICONS || {};

  /** 当前页面的导航标识（用于高亮） */
  function currentPage() {
    const path = location.pathname.replace(/\/index\.html$/, '/');
    return path;
  }

  /** 顶栏 */
  function buildHeader() {
    const page = currentPage();
    const links = [
      { href: '/', key: 'nav_home', label: '首页', match: '/' },
      { href: '/archive.html', key: 'nav_archive', label: '归档', match: '/archive' },
      { href: '/tags.html', key: 'nav_tags', label: '标签', match: '/tags' },
      { href: '/about.html', key: 'nav_about', label: '关于', match: '/about' },
    ];
    const navHtml = links
      .map((l) => {
        const active = page === l.match || (l.match !== '/' && page.startsWith(l.match));
        return `<a class="nav-link" href="${l.href}" data-setting="${l.key}"${active ? ' aria-current="page"' : ''}>${l.label}</a>`;
      })
      .join('');

    return `
      <header class="site-header">
        <div class="shell">
          <a class="brand" href="/">
            <span class="brand-mark" aria-hidden="true">N</span>
            <span class="brand-text" data-setting="site_name">北岸随笔</span>
          </a>
          <nav class="nav" aria-label="主导航">${navHtml}</nav>
          <div class="header-tools">
            <a class="icon-btn" href="/search.html" aria-label="搜索" title="搜索（按 / 快速聚焦）">
              ${ICONS.search || ''}
            </a>
            <button class="icon-btn theme-toggle" id="theme-toggle" type="button" aria-label="切换主题模式" title="浅色 / 深色 / 跟随系统">
              ${ICONS.sun || ''}${ICONS.moon || ''}${ICONS.auto || ''}
            </button>
            <button class="icon-btn menu-toggle" id="menu-toggle" type="button" aria-label="打开菜单" aria-expanded="false" aria-controls="mobile-drawer">
              ${ICONS.menu || ''}
            </button>
          </div>
        </div>
      </header>
    `;
  }

  /** 移动端抽屉 */
  function buildDrawer() {
    const page = currentPage();
    const links = [
      { href: '/', key: 'nav_home', label: '首页', match: '/' },
      { href: '/archive.html', key: 'nav_archive', label: '归档', match: '/archive' },
      { href: '/tags.html', key: 'nav_tags', label: '标签', match: '/tags' },
      { href: '/search.html', key: 'nav_search', label: '搜索', match: '/search' },
      { href: '/about.html', key: 'nav_about', label: '关于', match: '/about' },
    ];
    const navHtml = links
      .map((l) => {
        const active = page === l.match || (l.match !== '/' && page.startsWith(l.match));
        return `<a class="drawer-link" href="${l.href}" data-setting="${l.key}"${active ? ' aria-current="page"' : ''}>${l.label}</a>`;
      })
      .join('');

    return `
      <div class="mobile-drawer" id="mobile-drawer" hidden>
        <div class="drawer-scrim"></div>
        <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="站点菜单">
          <div class="drawer-head">
            <span class="brand-mark" aria-hidden="true">N</span>
            <button class="icon-btn" type="button" data-drawer-close aria-label="关闭菜单">${ICONS.close || ''}</button>
          </div>
          ${navHtml}
          <a class="drawer-link" href="/api/rss.xml">RSS 订阅</a>
        </div>
      </div>
    `;
  }

  /** 页脚 */
  function buildFooter() {
    const socials = [
      { key: 'social_github', icon: 'github', label: 'GitHub' },
      { key: 'social_email', icon: 'mail', label: '邮件' },
      { key: 'social_weibo', icon: 'weibo', label: '微博' },
      { key: 'social_x', icon: 'x', label: 'X' },
    ];
    const socialHtml = socials
      .map(
        (s) =>
          `<a class="icon-btn" data-social="${s.key}" href="#" target="_blank" rel="noopener noreferrer" aria-label="${s.label}" hidden>${
            ICONS[s.icon] || ''
          }</a>`
      )
      .join('');

    return `
      <footer class="site-footer">
        <div class="shell">
          <div class="footer-inner">
            <div class="footer-brand">
              <a class="brand" href="/">
                <span class="brand-mark" aria-hidden="true">N</span>
                <span class="brand-text" data-setting="site_name">北岸随笔</span>
              </a>
              <p class="footer-note" data-setting="site_meta_description">关于技术、产品与日常的长期记录。</p>
            </div>
            <div class="footer-col">
              <h4>浏览</h4>
              <ul>
                <li><a href="/" data-setting="nav_home">首页</a></li>
                <li><a href="/archive.html" data-setting="nav_archive">归档</a></li>
                <li><a href="/tags.html" data-setting="nav_tags">标签</a></li>
              </ul>
            </div>
            <div class="footer-col">
              <h4>关于</h4>
              <ul>
                <li><a href="/about.html" data-setting="nav_about">关于</a></li>
                <li><a href="/search.html" data-setting="nav_search">搜索</a></li>
                <li><a href="/api/rss.xml">RSS</a></li>
              </ul>
            </div>
            <div class="footer-social">${socialHtml}</div>
          </div>
          <div class="footer-bottom">
            <span data-setting="footer_left">© 2026 北岸随笔</span>
            <span data-setting="footer_right">由 Cloudflare Pages 提供托管</span>
          </div>
        </div>
      </footer>
      <button class="to-top" id="to-top" type="button" aria-label="返回顶部">${ICONS.arrowUp || ''}</button>
    `;
  }

  /** 社交链接：根据设置填 URL，未配置的隐藏 */
  function applySocials(settings) {
    document.querySelectorAll('[data-social]').forEach((a) => {
      const key = a.getAttribute('data-social');
      const url = (settings && settings[key] || '').trim();
      if (!url) {
        a.hidden = true;
        return;
      }
      if (key === 'social_email') {
        a.href = 'mailto:' + url.replace(/^mailto:/, '');
      } else {
        a.href = url;
      }
      a.hidden = false;
    });
  }

  /** 注入骨架 */
  function mount() {
    const headerSlot = document.getElementById('site-header');
    const drawerSlot = document.getElementById('site-drawer');
    const footerSlot = document.getElementById('site-footer');

    if (headerSlot) headerSlot.outerHTML = buildHeader();
    if (drawerSlot) drawerSlot.outerHTML = buildDrawer();
    if (footerSlot) footerSlot.outerHTML = buildFooter();

    // 抽屉关闭按钮
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-drawer-close]')) {
        const drawer = document.getElementById('mobile-drawer');
        if (drawer) {
          drawer.classList.remove('is-open');
          document.body.style.overflow = '';
          const opener = document.getElementById('menu-toggle');
          if (opener) opener.setAttribute('aria-expanded', 'false');
          window.setTimeout(() => {
            if (!drawer.classList.contains('is-open')) drawer.hidden = true;
          }, 240);
        }
      }
    });
  }

  window.Layout = { mount, applySocials, buildHeader, buildFooter, buildDrawer };
})();
{"path":"23d292b8cde0bfc4f20929d1efa61bcff7256700","mode":"100644","type":"blob"}
