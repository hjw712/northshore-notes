// 北岸随笔 · 文章目录
// 从 Markdown 渲染结果生成目录树，并用 IntersectionObserver 高亮当前所在章节
(function () {
  'use strict';

  /** 根据 window.__mdToc 渲染目录 */
  function buildToc(toc, container) {
    if (!container) return;
    if (!toc || !toc.length) {
      container.innerHTML = '<p class="toc-empty">这篇文章没有小标题</p>';
      container.hidden = false;
      return;
    }
    const items = toc
      .map(
        (t) =>
          `<li><a href="#${t.id}" class="toc-lv${t.level}" data-toc-id="${t.id}">${window.escapeHtml(t.text)}</a></li>`
      )
      .join('');
    container.innerHTML = `<ul>${items}</ul>`;
    container.hidden = false;
  }

  /** 监听滚动，高亮当前章节 */
  function observe(headings, container) {
    if (!headings.length) return;

    const links = {};
    container.querySelectorAll('[data-toc-id]').forEach((a) => {
      links[a.getAttribute('data-toc-id')] = a;
    });

    let active = null;

    function setActive(id) {
      if (id === active) return;
      if (active && links[active]) links[active].classList.remove('is-active');
      if (id && links[id]) {
        links[id].classList.add('is-active');
        // 让高亮项保持在可视范围内
        const box = container.getBoundingClientRect();
        const item = links[id].getBoundingClientRect();
        if (item.top < box.top + 20 || item.bottom > box.bottom - 20) {
          links[id].scrollIntoView({ block: 'nearest' });
        }
      }
      active = id;
    }

    if (!('IntersectionObserver' in window)) return;

    // 观察每个标题，取「最靠上且已进入视口」的那个作为当前节
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) {
          setActive(visible[0].target.id);
        }
      },
      // 上边界留出 100px，让标题进入这一带就切换
      { rootMargin: '-100px 0px -70% 0px', threshold: 0 }
    );
    headings.forEach((h) => io.observe(h));

    // 滚到底部时高亮最后一节
    window.addEventListener(
      'scroll',
      () => {
        if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 8) {
          setActive(headings[headings.length - 1].id);
        }
      },
      { passive: true }
    );
  }

  /**
   * 初始化文章页目录。
   * 依赖 renderMarkdown(..., { toc: true }) 已把目录数据写入 window.__mdToc。
   */
  function init() {
    const container = document.getElementById('toc');
    if (!container) return;

    const toc = window.__mdToc || [];
    buildToc(toc, container);

    const headings = Array.from(document.querySelectorAll('.article-body h2, .article-body h3, .article-body h4'))
      .filter((h) => h.id);
    observe(headings, container);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.TOC = { init, buildToc };
})();
{"path":"4bde3958ec7d7d860c6ec0d3453d02ad693f1a55","mode":"100644","type":"blob"}
