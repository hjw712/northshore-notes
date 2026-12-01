// 轻量 Markdown 渲染器（无外部依赖）
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, (_, s) => `<strong>${s}</strong>`);
  out = out.replace(/\*([^*]+)\*/g, (_, s) => `<em>${s}</em>`);
  // 图片：![alt](src) —— 放在链接处理之前，避免 alt 中的方括号干扰
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) => {
    const safe = /^(https?:\/\/|\/)/i.test(src) ? src : '';
    if (!safe) return '';
    const t = title ? ` title="${title}"` : '';
    return `<img src="${safe}" alt="${alt}"${t} loading="lazy" decoding="async">`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safe = /^(https?:\/\/|\/)/.test(href) ? href : '#';
    const external = /^https?:\/\//i.test(href);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${safe}"${attrs}>${label}</a>`;
  });
  return out;
}

function renderMarkdown(md) {
  // 容错：把字面量 "\n"（反斜杠+n）还原为真实换行，
  // 避免从外部粘贴的内容整篇挤成一行。
  const source = String(md || '').replace(/\\n/g, '\n');
  const lines = source.split(/\r?\n/);
  const html = [];
  let inCode = false;
  let codeBuf = [];
  let listType = null;

  const closeList = () => {
    if (listType) { html.push(`</${listType}>`); listType = null; }
  };

  for (const line of lines) {
    if (/^```/.test(line)) {
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        closeList();
        inCode = true;
      }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 1, 6);
      html.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      closeList();
      html.push(`<blockquote><p>${inline(line.replace(/^\s*>\s?/, ''))}</p></blockquote>`);
      continue;
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ul || ol) {
      const type = ul ? 'ul' : 'ol';
      if (listType !== type) { closeList(); html.push(`<${type}>`); listType = type; }
      html.push(`<li>${inline((ul || ol)[1])}</li>`);
      continue;
    }
    if (/^\s*$/.test(line)) { closeList(); continue; }
    closeList();
    html.push(`<p>${inline(line)}</p>`);
  }
  if (inCode && codeBuf.length) html.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  closeList();
  return html.join('\n');
}

window.renderMarkdown = renderMarkdown;
window.escapeHtml = escapeHtml;
