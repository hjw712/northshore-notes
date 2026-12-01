// 北岸随笔 · 前台公共渲染
// 参考 kn007 / cnkirito 的列表结构：日期 · 分类 · 阅读时长 → 标题 → 摘要 → 标签 + 阅读更多

function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function formatDateShort(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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

/* ---------- 多色标签：由标签名散列出色相 ---------- */

// 稳定散列：同一标签名始终得到同一色相
function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

// 12 组精心挑选的低饱和色相，浅色/深色模式各配一套前景与背景
const TAG_PALETTE = [
  { light: ['#ddf4ff', '#0969da'], dark: ['#121d2f', '#79c0ff'] },   // 蓝
  { light: ['#dafbe1', '#1a7f37'], dark: ['#12261a', '#56d364'] },   // 绿
  { light: ['#fff8c5', '#9a6700'], dark: ['#272115', '#e3b341'] },   // 黄
  { light: ['#ffebe9', '#cf222e'], dark: ['#2b1618', '#ff7b72'] },   // 红
  { light: ['#fbefff', '#8250df'], dark: ['#251a33', '#d2a8ff'] },   // 紫
  { light: ['#fff0e8', '#bc4c00'], dark: ['#2b1a12', '#ffa657'] },   // 橙
  { light: ['#eaeef2', '#57606a'], dark: ['#1c2128', '#8b949e'] },   // 灰
  { light: ['#e7f6ef', '#0f766e'], dark: ['#10201e', '#56d4c0'] },   // 青
  { light: ['#f6e9ff', '#a475e9'], dark: ['#241a2f', '#c297ff'] },   // 淡紫
  { light: ['#e8f4f8', '#0e7490'], dark: ['#0f1f24', '#67d1e8'] },   // 蓝绿
  { light: ['#fdeef2', '#b6234f'], dark: ['#2a1219', '#ff8fa8'] },   // 玫红
  { light: ['#f2f0e6', '#7a6a2f'], dark: ['#222017', '#c9bd7d'] },   // 卡其
];

function tagStyle(name) {
  const p = TAG_PALETTE[hashString(String(name)) % TAG_PALETTE.length];
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const pair = dark ? p.dark : p.light;
  return `background:${pair[0]};color:${pair[1]};`;
}

/* ---------- 显示开关 ---------- */

function getDisplayFlags() {
  const flags = { showViewCount: true, showReadTime: true };
  const s = window.BlogSettings && window.BlogSettings.current;
  if (s) {
    flags.showViewCount = s.show_view_count !== 'off';
    flags.showReadTime = s.show_read_time !== 'off';
  }
  return flags;
}

/* ---------- 字数与阅读时长 ---------- */

// 中文按字计、西文按词计
function countWords(text) {
  const str = String(text || '');
  const cjk = (str.match(/[一-鿿　-〿]/g) || []).length;
  const latin = (str.replace(/[一-鿿　-〿]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

// 参考站的表述：「8 分钟读完 (大约 2130 个字)」
function readTimeLabel(post) {
  const minutes = Number(post.readTime) || 5;
  const words = post.wordCount || countWords(post.content || '');
  const m = minutes >= 60
    ? Math.floor(minutes / 60) + ' 小时'
    : minutes + ' 分钟';
  return `${m}读完 (大约 ${words} 个字)`;
}

/* ---------- 元信息行 ---------- */

function buildMeta(p, opts) {
  const flags = opts && opts.flags ? opts.flags : getDisplayFlags();
  const parts = [];
  parts.push(
    `<span class="meta-item">${ICONS.calendar}${window.escapeHtml(formatDateShort(p.createdAt))}</span>`
  );
  if (p.category) {
    parts.push(
      `<a class="meta-item" href="/tags.html#${encodeURIComponent(p.category)}">${ICONS.folder}${window.escapeHtml(p.category)}</a>`
    );
  }
  if (flags.showReadTime) {
    parts.push(`<span class="meta-item meta-read">${ICONS.clock}${window.escapeHtml(readTimeLabel(p))}</span>`);
  }
  if (flags.showViewCount) {
    parts.push(`<span class="meta-item">${ICONS.eye}${p.views} 次浏览</span>`);
  }
  return parts.join('<span class="meta-sep">·</span>');
}

/* ---------- 标签渲染 ---------- */

function renderTags(tags, withCount) {
  if (!tags || !tags.length) return '';
  return `<div class="post-tags">${tags
    .map((t) => {
      const count = withCount && withCount[t] ? `<span class="tag-count">${withCount[t]}</span>` : '';
      return `<a class="tag" style="${tagStyle(t)}" href="/tags.html#${encodeURIComponent(t)}">${window.escapeHtml(t)}${count}</a>`;
    })
    .join('')}</div>`;
}

/* ---------- 单篇文章条目（首页 / 归档 / 标签共用） ---------- */

// opts: { showCover, titleTag, flags }
function renderPostEntry(p, opts) {
  const o = opts || {};
  const showCover = o.showCover !== false;
  const titleTag = o.titleTag || 'h2';
  const flags = o.flags || getDisplayFlags();

  const cover = (showCover && p.coverImage)
    ? `<a class="post-cover" href="${postHref(p)}"><img src="${window.escapeHtml(p.coverImage)}" alt="" loading="lazy" decoding="async"></a>`
    : '';

  return `
    <article class="post-entry">
      ${cover}
      <div class="post-meta">${buildMeta(p, { flags })}</div>
      <${titleTag} class="post-title"><a href="${postHref(p)}">${window.escapeHtml(p.title)}</a></${titleTag}>
      ${p.excerpt ? `<p class="post-excerpt">${window.escapeHtml(p.excerpt)}</p>` : ''}
      <div class="post-foot">
        ${renderTags(p.tags)}
        <a class="read-more" href="${postHref(p)}">阅读更多</a>
      </div>
    </article>
    <hr class="post-sep">
  `;
}

/* ---------- 文章列表：单栏内容流 ---------- */

function renderPostList(container, posts) {
  if (!posts || !posts.length) {
    container.innerHTML = '<div class="empty-state">还没有发布任何文章。</div>';
    return;
  }
  const flags = getDisplayFlags();
  container.innerHTML = posts.map((p) => renderPostEntry(p, { flags, titleTag: 'h2' })).join('');
}

/* ---------- 侧栏 ---------- */

function renderSidebar(posts) {
  const tagCounts = {};
  (posts || []).forEach((p) => (p.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
  const tags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]);
  const sideTags = document.getElementById('side-tags');
  if (sideTags) {
    sideTags.innerHTML = tags.length
      ? tags.map((t) => `<a class="tag" style="${tagStyle(t)}" href="/tags.html#${encodeURIComponent(t)}">${window.escapeHtml(t)}<span class="tag-count">${tagCounts[t]}</span></a>`).join('')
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
    // 标签色随主题变化，重绘侧栏与列表中的胶囊
    if (window.BlogSettings && window.BlogSettings.current) {
      window.BlogSettings.apply(window.BlogSettings.current);
    }
  });
}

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

/* ---------- 图片兜底：加载失败时移除占位，避免破图 ---------- */

// 图片 error 事件不冒泡，用捕获阶段监听
function initImageFallback() {
  window.addEventListener('error', (e) => {
    const el = e.target;
    if (!el || el.tagName !== 'IMG') return;
    if (el.classList.contains('article-cover')) {
      el.remove();
      return;
    }
    const box = el.closest ? el.closest('.post-cover') : null;
    if (box) box.remove();
  }, true);
}

window.renderPostList = renderPostList;
window.renderPostEntry = renderPostEntry;
window.renderSidebar = renderSidebar;
window.formatDate = formatDate;
window.formatDateShort = formatDateShort;
window.postHref = postHref;
window.ICONS = ICONS;
window.tagStyle = tagStyle;
window.readTimeLabel = readTimeLabel;
window.countWords = countWords;
window.renderTags = renderTags;
window.initThemeToggle = initThemeToggle;
window.initLocalTheme = initLocalTheme;
window.initReadingProgress = initReadingProgress;
window.initImageFallback = initImageFallback;
initImageFallback();
