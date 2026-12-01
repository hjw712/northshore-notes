// 北岸随笔 · 前台公共渲染
// 布局遵循 Swiss Modernism：严格栅格、非对称留白、克制装饰。

/* ---------- 日期与链接 ---------- */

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

function formatMonth(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`;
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
  arrowRight: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h9.6M9 4.2l3.8 3.8L9 11.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrowUp: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 13V3.4M4.2 7 8 3.2 11.8 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pin: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M9.6 1.8 14.2 6.4l-1.9 1-1 3.4-4.7-4.7 3.4-1 1-1.9ZM6.6 9.4 2.2 13.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.6" stroke="currentColor" stroke-width="1.4"/><path d="M10.6 10.6 14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  rss: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="4" cy="12" r="1.5" fill="currentColor"/><path d="M2.6 7.4a6 6 0 0 1 6 6M2.6 3.2a10.2 10.2 0 0 1 10.2 10.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  copy: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M10.5 3.5h-7a1 1 0 0 0-1 1v7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  weibo: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><ellipse cx="8.6" cy="10.4" rx="5.2" ry="3.4" stroke="currentColor" stroke-width="1.3"/><path d="M5.6 4.6a2.6 2.6 0 1 1 4.2 3.4M4.2 8.4a1.8 1.8 0 1 1 2.9 2.3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  telegram: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14.2 2.4 7.4 9.2l-1.4 4-1.8-4.6L.4 7.2 14.2 2.4Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="m6 8.6 3.2-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  x: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  github: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 1.4a6.6 6.6 0 0 0-2.1 12.9c.3.1.5-.1.5-.3v-1.2c-1.9.4-2.3-.8-2.3-.8-.3-.8-.8-1-.8-1-.6-.4 0-.4 0-.4.7 0 1.1.7 1.1.7.6 1.1 1.6.8 2 .6 0-.5.2-.8.4-1-1.5-.2-3.1-.8-3.1-3.4 0-.7.3-1.3.7-1.8 0-.2-.3-.9.1-1.8 0 0 .6-.2 1.9.7a6.6 6.6 0 0 1 3.5 0c1.3-.9 1.9-.7 1.9-.7.4.9.1 1.6.1 1.8.4.5.7 1.1.7 1.8 0 2.6-1.6 3.2-3.1 3.4.2.2.4.6.4 1.3v1.9c0 .2.1.4.5.3A6.6 6.6 0 0 0 8 1.4Z" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>',
  mail: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.6" stroke="currentColor" stroke-width="1.3"/><path d="m2.4 4.6 5.6 4 5.6-4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sun: '<svg class="icon-sun" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="3.1" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.4v1.5M8 13.1v1.5M1.4 8h1.5M13.1 8h1.5M3.3 3.3l1 1M11.7 11.7l1 1M12.7 3.3l-1 1M4.3 11.7l-1 1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  moon: '<svg class="icon-moon" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13.6 9.6A5.9 5.9 0 0 1 6.4 2.4a5.9 5.9 0 1 0 7.2 7.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  auto: '<svg class="icon-auto" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.4" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.6a6.4 6.4 0 0 0 0 12.8Z" fill="currentColor"/></svg>',
  menu: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.4 4.5h11.2M2.4 8h11.2M2.4 11.5h11.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
};

/* ---------- 多色标签：由标签名散列出色相 ---------- */

// 12 组精心挑选的低饱和色相。
// 这里只保留「色相索引 → CSS 变量名」的映射，实际颜色由 style.css 定义，
// 因此切换主题时标签胶囊会自动变色，无需重新渲染 DOM。
const TAG_PALETTE_SIZE = 12;

// 稳定散列：同一标签名始终得到同一色相
function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

// 返回该标签对应的色相索引
function tagIndex(name) {
  return hashString(String(name)) % TAG_PALETTE_SIZE;
}

/* ---------- 显示开关 ---------- */

function getDisplayFlags() {
  const flags = {
    showViewCount: true,
    showReadTime: true,
    showToc: true,
    showRelated: true,
    showShare: true,
    showCodeCopy: true,
    showAuthor: true,
  };
  const s = window.BlogSettings && window.BlogSettings.current;
  if (s) {
    flags.showViewCount = s.show_view_count !== 'off';
    flags.showReadTime = s.show_read_time !== 'off';
    flags.showToc = s.show_toc !== 'off';
    flags.showRelated = s.show_related !== 'off';
    flags.showShare = s.show_share !== 'off';
    flags.showCodeCopy = s.show_code_copy !== 'off';
    flags.showAuthor = s.show_author !== 'off';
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
  const m = minutes >= 60 ? Math.floor(minutes / 60) + ' 小时' : minutes + ' 分钟';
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
  // 分隔符由 CSS 伪元素生成（.meta-item:not(:last-child)::after），
  // 这样换行时「·」会跟着上一项走，不会孤零零地跑到下一行行首。
  return parts.join('');
}

/* ---------- 标签渲染 ---------- */

function renderTags(tags, withCount) {
  if (!tags || !tags.length) return '';
  return `<div class="post-tags">${tags
    .map((t) => {
      const count = withCount && withCount[t] ? `<span class="tag-count">${withCount[t]}</span>` : '';
      return `<a class="tag" data-tag="${tagIndex(t)}" href="/tags.html#${encodeURIComponent(t)}">${window.escapeHtml(t)}${count}</a>`;
    })
    .join('')}</div>`;
}

/* ---------- 统计聚合 ---------- */

/** 汇总文章数据：标签计数、分类计数、年份计数 */
function collectStats(posts) {
  const tagCounts = {};
  const catCounts = {};
  const yearCounts = {};
  let views = 0;

  (posts || []).forEach((p) => {
    views += p.views || 0;
    (p.tags || []).forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
    if (p.category) catCounts[p.category] = (catCounts[p.category] || 0) + 1;
    const y = new Date(p.createdAt).getFullYear();
    if (!isNaN(y)) yearCounts[y] = (yearCounts[y] || 0) + 1;
  });

  return {
    tagCounts,
    catCounts,
    yearCounts,
    views,
    tagCount: Object.keys(tagCounts).length,
    catCount: Object.keys(catCounts).length,
    yearCount: Object.keys(yearCounts).length,
  };
}

/* ---------- 文章条目 ---------- */

/**
 * 列表条目（大行式）：序号 + 元信息 + 标题 + 摘要 + 标签
 * @param {object} p 文章
 * @param {object} opts { index, flags, showCover }
 */
function renderPostRow(p, opts) {
  const o = opts || {};
  const flags = o.flags || getDisplayFlags();
  const index = o.index != null ? String(o.index).padStart(2, '0') : '';

  const cover = o.showCover && p.coverImage
    ? `<a class="post-cover" href="${postHref(p)}"><img src="${window.escapeHtml(p.coverImage)}" alt="" loading="lazy" decoding="async"></a>`
    : '';

  const pinBadge = p.pinned
    ? `<span class="meta-item meta-pin">${ICONS.pin}置顶</span>`
    : '';

  return `
    <article class="post-row">
      <div class="post-index">${index}</div>
      <div class="post-row-body">
        <div class="post-meta">${pinBadge}${buildMeta(p, { flags })}</div>
        <h2 class="post-row-title"><a href="${postHref(p)}">${window.escapeHtml(p.title)}</a></h2>
        ${p.excerpt ? `<p class="post-row-excerpt">${window.escapeHtml(p.excerpt)}</p>` : ''}
        <div class="post-foot">
          ${renderTags(p.tags)}
          <a class="read-more" href="${postHref(p)}">阅读全文 ${ICONS.arrowRight}</a>
        </div>
      </div>
    </article>
  `;
}

/** 兼容旧调用：渲染单篇文章条目 */
function renderPostEntry(p, opts) {
  const o = opts || {};
  const titleTag = o.titleTag || 'h2';
  const flags = o.flags || getDisplayFlags();
  const cover = o.showCover !== false && p.coverImage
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
        <a class="read-more" href="${postHref(p)}">阅读全文 ${ICONS.arrowRight}</a>
      </div>
    </article>
  `;
}

/* ---------- 首页 ---------- */

/**
 * 渲染首页：精选区 + 最新文章 + 分类导航
 */
function renderHome(container, posts) {
  if (!container) return;
  if (!posts || !posts.length) {
    container.innerHTML = '<div class="empty-state">还没有发布任何文章。</div>';
    return;
  }

  const flags = getDisplayFlags();
  const stats = collectStats(posts);

  // 置顶文章单独抽出来做「精选」区，其余按时间倒序进列表
  const pinned = posts.filter((p) => p.pinned);
  const rest = posts.filter((p) => !p.pinned);
  const featuredMain = pinned[0] || posts[0];
  const featuredSide = (pinned.length > 1 ? pinned.slice(1) : []).concat(rest.slice(0, 3)).slice(0, 3);

  const mainCover = featuredMain.coverImage
    ? `<a class="featured-cover" href="${postHref(featuredMain)}"><img src="${window.escapeHtml(featuredMain.coverImage)}" alt="" loading="lazy" decoding="async"></a>`
    : '';

  const sideHtml = featuredSide
    .map(
      (p) => `
      <article class="featured-item">
        <div class="post-meta">${buildMeta(p, { flags })}</div>
        <h3><a href="${postHref(p)}">${window.escapeHtml(p.title)}</a></h3>
        ${p.excerpt ? `<p>${window.escapeHtml(p.excerpt)}</p>` : ''}
      </article>`
    )
    .join('');

  const listHtml = rest
    .slice(featuredMain === pinned[0] ? 0 : 0)
    .map((p, i) => renderPostRow(p, { index: i + 1, flags }))
    .join('');

  // 分类导航
  const cats = Object.keys(stats.catCounts).sort((a, b) => stats.catCounts[b] - stats.catCounts[a]);
  const catHtml = cats
    .map(
      (c) => `
      <a class="cat-card" href="/tags.html#${encodeURIComponent(c)}">
        <b>${window.escapeHtml(c)}</b>
        <span>${stats.catCounts[c]} 篇</span>
      </a>`
    )
    .join('');

  container.innerHTML = `
    <section class="featured">
      <h2 class="section-title">精选</h2>
      <div class="featured-grid">
        <div class="featured-main">
          ${mainCover}
          <div class="post-meta">${buildMeta(featuredMain, { flags })}</div>
          <h2 class="featured-title"><a href="${postHref(featuredMain)}">${window.escapeHtml(featuredMain.title)}</a></h2>
          ${featuredMain.excerpt ? `<p class="lede">${window.escapeHtml(featuredMain.excerpt)}</p>` : ''}
        </div>
        <div class="featured-side">${sideHtml}</div>
      </div>
    </section>

    <section class="latest">
      <h2 class="section-title">最新文章</h2>
      <div class="latest-grid">${listHtml}</div>
    </section>

    <section class="categories">
      <h2 class="section-title">分类</h2>
      <div class="cat-grid">${catHtml}</div>
    </section>
  `;

  // 侧栏统计与标签
  renderSidebar(posts, stats);
}

/** 渲染首页侧栏 */
function renderSidebar(posts, stats) {
  const s = stats || collectStats(posts);
  const tags = Object.keys(s.tagCounts).sort((a, b) => s.tagCounts[b] - s.tagCounts[a]);
  const sideTags = document.getElementById('side-tags');
  if (sideTags) {
    sideTags.innerHTML = tags.length
      ? tags
          .map(
            (t) =>
              `<a class="tag" data-tag="${tagIndex(t)}" href="/tags.html#${encodeURIComponent(t)}">${window.escapeHtml(t)}<span class="tag-count">${s.tagCounts[t]}</span></a>`
          )
          .join('')
      : '<p class="muted">暂无标签</p>';
  }

  const years = Object.keys(s.yearCounts).sort((a, b) => Number(b) - Number(a));
  const sideArchive = document.getElementById('side-archive');
  if (sideArchive) {
    sideArchive.innerHTML = years.length
      ? years
          .map(
            (y) =>
              `<a href="/archive.html#y${y}"><span>${y} 年</span><span>${s.yearCounts[y]} 篇</span></a>`
          )
          .join('')
      : '<p class="muted">暂无归档</p>';
  }

  // 首屏统计
  const setStat = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setStat('stat-posts', (posts || []).length);
  setStat('stat-views', s.views);
  setStat('stat-tags', s.tagCount);
  setStat('stat-years', s.yearCount);

  const statsBox = document.getElementById('hero-stats');
  if (statsBox && (posts || []).length) statsBox.hidden = false;
}

/* ---------- 文章列表（兼容旧调用） ---------- */

function renderPostList(container, posts) {
  if (!container) return;
  if (!posts || !posts.length) {
    container.innerHTML = '<div class="empty-state">还没有发布任何文章。</div>';
    return;
  }
  const flags = getDisplayFlags();
  container.innerHTML = `<div class="latest-grid">${posts
    .map((p, i) => renderPostRow(p, { index: i + 1, flags }))
    .join('')}</div>`;
}

/* ---------- 主题切换 ---------- */
// 主题裁决统一交给 theme.js，避免此处与 settings.js 互相覆盖。

function initThemeToggle() {
  if (window.Theme) window.Theme.init();
}

function initLocalTheme() {
  if (!window.Theme) return;
  window.Theme.apply(window.Theme.resolveMode());
}

/* ---------- 导出 ---------- */

window.renderPostList = renderPostList;
window.renderPostEntry = renderPostEntry;
window.renderPostRow = renderPostRow;
window.renderHome = renderHome;
window.renderSidebar = renderSidebar;
window.renderTags = renderTags;
window.collectStats = collectStats;
window.buildMeta = buildMeta;
window.formatDate = formatDate;
window.formatDateShort = formatDateShort;
window.formatMonth = formatMonth;
window.postHref = postHref;
window.ICONS = ICONS;
window.tagIndex = tagIndex;
window.readTimeLabel = readTimeLabel;
window.countWords = countWords;
window.getDisplayFlags = getDisplayFlags;
window.initThemeToggle = initThemeToggle;
window.initLocalTheme = initLocalTheme;
{"path":"99831b7ab28058fbb4dd4fa9cbcc9fcdc1a47c8d","mode":"100644","type":"blob"}
