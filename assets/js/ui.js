// 北岸随笔 · 通用交互
// 移动端抽屉菜单、返回顶部、代码复制、阅读进度、滚动显现动效
(function () {
  'use strict';

  /* ---------- 移动端抽屉菜单 ---------- */

  function initDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    const opener = document.getElementById('menu-toggle');
    if (!drawer || !opener) return;

    const panel = drawer.querySelector('.drawer-panel');
    const scrim = drawer.querySelector('.drawer-scrim');
    let lastFocus = null;

    function open() {
      lastFocus = document.activeElement;
      drawer.hidden = false;
      // 强制回流，确保 transition 生效
      void drawer.offsetWidth;
      drawer.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      opener.setAttribute('aria-expanded', 'true');
      const first = panel.querySelector('a, button');
      if (first) first.focus();
    }

    function close() {
      drawer.classList.remove('is-open');
      document.body.style.overflow = '';
      opener.setAttribute('aria-expanded', 'false');
      window.setTimeout(() => {
        if (!drawer.classList.contains('is-open')) drawer.hidden = true;
      }, 240);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    opener.addEventListener('click', () => {
      if (drawer.classList.contains('is-open')) close();
      else open();
    });
    if (scrim) scrim.addEventListener('click', close);
    panel.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) close();
      // 焦点锁在抽屉内
      if (e.key === 'Tab' && drawer.classList.contains('is-open')) {
        const focusables = panel.querySelectorAll('a[href], button:not([disabled])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    // 视口变宽时自动关闭抽屉，避免状态残留
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && drawer.classList.contains('is-open')) close();
    });
  }

  /* ---------- 返回顶部 ---------- */

  function initToTop() {
    const btn = document.getElementById('to-top');
    if (!btn) return;
    let ticking = false;

    function update() {
      const y = window.scrollY;
      btn.classList.toggle('is-visible', y > 600);
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          window.requestAnimationFrame(update);
          ticking = true;
        }
      },
      { passive: true }
    );
    update();

    btn.addEventListener('click', () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ---------- 代码复制 ---------- */

  function initCodeCopy() {
    document.addEventListener('click', async (e) => {
      const btn = e.target.closest('.code-copy');
      if (!btn) return;
      const block = btn.closest('.code-block');
      const code = block && block.querySelector('pre code');
      if (!code) return;

      const text = code.innerText;
      const label = btn.querySelector('span');
      const original = label ? label.textContent : '';

      try {
        await navigator.clipboard.writeText(text);
        if (label) label.textContent = '已复制';
        btn.classList.add('is-copied');
      } catch (err) {
        // 剪贴板不可用时退回到选中方案
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          if (label) label.textContent = '已复制';
          btn.classList.add('is-copied');
        } catch (e2) {
          if (label) label.textContent = '复制失败';
        }
        document.body.removeChild(ta);
      }

      window.setTimeout(() => {
        if (label) label.textContent = original;
        btn.classList.remove('is-copied');
      }, 1800);
    });
  }

  /* ---------- 阅读进度条 ---------- */

  function initReadingProgress() {
    const bar = document.getElementById('reading-progress');
    const article = document.getElementById('article');
    if (!bar || !article) return;

    let ticking = false;

    function update() {
      const rect = article.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      if (total <= 0) {
        bar.style.width = '0%';
        ticking = false;
        return;
      }
      const done = Math.min(Math.max(-rect.top / total, 0), 1);
      bar.style.width = (done * 100).toFixed(2) + '%';
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          window.requestAnimationFrame(update);
          ticking = true;
        }
      },
      { passive: true }
    );
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- 滚动显现动效 ---------- */

  function initReveal() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targets = document.querySelectorAll('[data-reveal]');
    if (!targets.length) return;
    if (reduce || !('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-revealed'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );
    targets.forEach((el) => io.observe(el));
  }

  /* ---------- 图片兜底：加载失败时移除占位，避免破图 ---------- */

  function initImageFallback() {
    window.addEventListener(
      'error',
      (e) => {
        const el = e.target;
        if (!el || el.tagName !== 'IMG') return;
        if (el.classList.contains('article-cover')) {
          el.remove();
          return;
        }
        const box = el.closest ? el.closest('.post-cover, .featured-cover') : null;
        if (box) box.remove();
      },
      true
    );
  }

  /* ---------- 复制当前页链接 ---------- */

  function initShare() {
    document.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-share]');
      if (!btn) return;
      const kind = btn.getAttribute('data-share');
      const url = location.href;
      const title = document.title;

      if (kind === 'copy') {
        try {
          await navigator.clipboard.writeText(url);
          btn.classList.add('is-copied');
          window.setTimeout(() => btn.classList.remove('is-copied'), 1800);
        } catch (err) {
          window.prompt('复制下面的链接：', url);
        }
        return;
      }

      const targets = {
        weibo: `https://service.weibo.com/share/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
        x: `https://x.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
        telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
      };
      const target = targets[kind];
      if (!target) return;
      window.open(target, '_blank', 'noopener,noreferrer,width=640,height=520');
    });
  }

  /* ---------- 键盘快捷键：/ 聚焦搜索 ---------- */

  function initShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) return;
      const search = document.getElementById('search-input');
      if (search) {
        e.preventDefault();
        search.focus();
        search.select();
      }
    });
  }

  // 统一初始化
  function init() {
    initDrawer();
    initToTop();
    initCodeCopy();
    initReadingProgress();
    initReveal();
    initImageFallback();
    initShare();
    initShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.UI = { init, initDrawer, initToTop, initCodeCopy, initReadingProgress, initReveal, initShare };
})();
{"path":"f165a4f38f80b57575f8265d02b4877c085aa735","mode":"100644","type":"blob"}
