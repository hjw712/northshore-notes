// 北岸随笔 · 前台公共渲染
// 包含：日期格式化、文章列表渲染、侧栏渲染、主题切换、阅读进度

function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function formatDateShort(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function postHref(post) {
  return `/post.html?slug=${encodeURIComponent(post.slug)}`;
}

/* ---------- 内联 SVG 图标（不使用 emoji） ---------- */

const ICONS = {
  clock: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.3"/><path d="M8 4.5V8l2.4 1.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  eye: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.6 8s2.4-4 6.4-4 6.4 4 6.4 4-2.4 4-6.4 4-6.4-4-6.4-4Z" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.8" fill="currentColor"/></svg>',
  calendar: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.6" stroke="currentColor" stroke-width="1.3"/><path d="M2.2 6.4h11.6M5.4 1.9v2.4M10.6 1.9v2.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  folder: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.8 12.6V3.4h4l1.6 2h6.8v7.2a.9.9 0 0 1-.9.9H2.7a.9.9 0 0 1-.9-.9Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  arrowLeft: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8H3.4M7 4.2 3.2 8 7 11.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sun: '<svg class="icon-sun" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="3.1" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.4v1.5M8 13.1v1.5M1.4 8h1.5M13.1 8h1.5M3.3 3.3l1 1M11.7 11.7l1 1M12.7 3.3l-1 1M4.3 11.7l-1 1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  moon: '<svg class="icon-moon" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13.6 9.6A5.9 5.9 0 0 1 6.4 2.4a5.9 5.9 0 1 0 7.2 7.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};

/* ---------- 显示开关 ---------- */

/** 读取全局显示选项（浏览量、阅读时长） */
function getDisplayFlags() {
  const flags = { showViewCount: true, showReadTime: true };
  const s = window.BlogSettings && window.BlogSettings.current;
  if (s) {
    flags.showViewCount = s.show_view_count !== 'off';
    flags.showReadTime = s.show_read_time !== 'off';
  }
  return flags;
}

/* ---------- 文章列表渲染 ---------- */

function buildMeta(p, opts) {
  const flags = opts && opts.flags ? opts.flags : getDisplayFlags();
  const parts = [];
  parts.push(
    `<span class="meta-item">${ICONS.calendar}${window.escapeHtml(formatDateShort(p.createdAt))}</span>`
  );
  if (p.category) {
    parts.push(
      `<span class="meta-item">${ICONS.folder}${window.escapeHtml(p.category)}</span>`
    );
  }
  if (flags.showReadTime) {
    parts.push(`<span class="meta-item">${ICONS.clock}${p.readTime} 分钟阅读</span>`);
  }
  if (flags.showViewCount) {
    parts.push(`<span class="meta-item">${ICONS.eye}${p.views} 次浏览</span>`);
  }
  return parts.join('<span class="dot"></span>');
}

function renderPostList(container, posts) {
  if (!posts || !posts.length) {
    container.innerHTML = '<div class="empty-state">还没有发布任何文章。</div>';
    return;
  }
  const flags = getDisplayFlags();
  const [featured, ...rest] = posts;

  // 头条文章
  let html = '';
  if (featured) {
    const cover = featured.coverImage
      ? `<div class="post-cover"><img src="${window.escapeHtml(featured.coverImage)}" alt="" loading="eager" decoding="async"></div>`
      : '';
    html += `
      <article class="post-featured${cover ? '' : ' no-cover'}">
        ${cover}
        <div>
          <div class="post-meta">${buildMeta(featured, { flags })}</div>
          <h2 class="post-title"><a href="${postHref(featured)}">${window.escapeHtml(featured.title)}</a></h2>
          ${featured.excerpt ? `<p class="post-excerpt">${window.escapeHtml(featured.excerpt)}</p>` : ''}
          ${renderTags(featured.tags)}
        </div>
      </article>
    `;
  }

  // 其余文章
  html += rest.map((p) => {
    const cover = p.coverImage
      ? `<div class="post-cover"><img src="${window.escapeHtml(p.coverImage)}" alt="" loading="lazy" decoding="async"></div>`
      : '';
    return `
      <article class="post-item">
        <div>
          <div class="post-meta">${buildMeta(p, { flags })}</div>
          <h3 class="post-title"><a href="${postHref(p)}">${window.escapeHtml(p.title)}</a></h3>
          ${p.excerpt ? `<p class="post-excerpt">${window.escapeHtml(p.excerpt)}</p>` : ''}
          ${renderTags(p.tags)}
        </div>
        ${cover}
      </article>
    `;
  }).join('');

  container.innerHTML = html;
}

function renderTags(tags) {
  if (!tags || !tags.length) return '';
  return `<div class="post-tags">${tags
    .map((t) => `<a class="tag" href="/tags.html#${encodeURIComponent(t)}">#${window.escapeHtml(t)}</a>`)
    .join('')}</div>`;
}

/* ---------- 侧栏渲染 ---------- */

function renderSidebar(posts) {
  const tagCounts = {};
  (posts || []).forEach((p) => (p.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
  const tags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]);
  const sideTags = document.getElementById('side-tags');
  if (sideTags) {
    sideTags.innerHTML = tags.length
      ? tags.map((t) => `<a class="tag" href="/tags.html#${encodeURIComponent(t)}">${window.escapeHtml(t)}<span class="tag-count">${tagCounts[t]}</span></a>`).join('')
      : '<span class="post-excerpt">暂无标签</span>';
  }

  const yearCounts = {};
  (posts || []).forEach((p) => {
    const y = new Date(p.createdAt).getFullYear();
    if (!isNaN(y)) yearCounts[y] = (yearCounts[y] || 0) + 1;
  });
  const years = Object.keys(yearCounts).sort((a, b) => Number(b) - Number(a));
  const sideArchive = document.getElementById('side-archive');
  if (sideArchive) {
    sideArchive.innerHTML = years.length
      ? years.map((y) => `<a href="/archive.html#y${y}">${y} 年<span>${yearCounts[y]} 篇</span></a>`).join('')
      : '<span class="post-excerpt">暂无归档</span>';
  }
}

/* ---------- 主题切换 ---------- */

function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('nb-theme', next); } catch (e) {}
  });
}

/** 用户手动选择过主题后，优先于后台设置的 auto 模式 */
function initLocalTheme() {
  try {
    const saved = localStorage.getItem('nb-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch (e) {}
}

/* ---------- 阅读进度条 ---------- */

function initReadingProgress() {
  const bar = document.getElementById('reading-progress');
  if (!bar) return;
  const article = document.getElementById('article');
  if (!article) return;

  const update = () => {
    const rect = article.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    if (total <= 0) { bar.style.width = '0%'; return; }
    const done = Math.min(Math.max(-rect.top / total, 0), 1);
    bar.style.width = (done * 100).toFixed(2) + '%';
  };

  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
}

window.renderPostList = renderPostList;
window.renderSidebar = renderSidebar;
window.formatDate = formatDate;
window.formatDateShort = formatDateShort;
window.postHref = postHref;
window.ICONS = ICONS;
window.initThemeToggle = initThemeToggle;
window.initLocalTheme = initLocalTheme;
window.initReadingProgress = initReadingProgress;
