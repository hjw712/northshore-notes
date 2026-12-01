// 北岸随笔 · 前台公共渲染

function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function postHref(post) {
  return `/post.html?slug=${encodeURIComponent(post.slug)}`;
}

function renderPostList(container, posts) {
  if (!posts.length) {
    container.innerHTML = '<p class="post-excerpt">暂无已发布的文章。</p>';
    return;
  }
  container.innerHTML = posts.map((p) => `
    <article class="post-item">
      <div class="post-meta">${formatDate(p.createdAt)} · ${window.escapeHtml(p.category)}</div>
      <h2 class="post-title"><a href="${postHref(p)}">${window.escapeHtml(p.title)}</a></h2>
      <p class="post-excerpt">${window.escapeHtml(p.excerpt)}</p>
      <div class="post-tags">${p.readTime} 分钟阅读 · ${p.views} 次浏览 · ${(p.tags || []).map((t) => '#' + window.escapeHtml(t)).join(' ')}</div>
    </article>
  `).join('');
}

function renderSidebar(posts) {
  const tagCounts = {};
  (posts || []).forEach((p) => (p.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
  const tags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]);
  const sideTags = document.getElementById('side-tags');
  if (sideTags) {
    sideTags.innerHTML = tags.length
      ? tags.map((t) => `<a class="tag" href="/tags.html">${window.escapeHtml(t)}</a>`).join('')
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
      ? years.map((y) => `<a href="/archive.html">${y} 年 · ${yearCounts[y]} 篇</a>`).join('<br>')
      : '<span class="post-excerpt">暂无归档</span>';
  }
}

window.renderPostList = renderPostList;
window.renderSidebar = renderSidebar;
window.formatDate = formatDate;
window.postHref = postHref;
