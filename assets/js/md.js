// 轻量 Markdown 渲染器（无外部依赖）
// 支持：标题（含锚点）、段落、列表、引用、代码块、分隔线、图片、链接、视频
//
// 视频写法有三种：
//   1. ![说明](https://.../clip.mp4)      —— 按扩展名自动识别为视频
//   2. !video[说明](https://.../clip.mp4) —— 显式声明视频（推荐，扩展名无关）
//   3. !embed[说明](https://www.bilibili.com/video/BVxxx)
//      —— 嵌入第三方视频站（哔哩哔哩 / YouTube / Vimeo），自动转成 iframe
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 生成标题锚点 ID：保留中文，英文转小写连字符 */
function slugify(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

/* ---------- 视频相关 ---------- */

// 常见视频扩展名。用于把 ![](x.mp4) 自动识别为视频。
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv|ogg|avi|mkv|flv)(\?|#|$)/i;

/** 判断 URL 是否指向一个视频文件 */
function isVideoUrl(src) {
  return VIDEO_EXT_RE.test(String(src || ''));
}

/**
 * 安全过滤：只允许站内相对路径或 http(s) 绝对地址。
 * 阻断 javascript: / data: 等可执行协议。
 */
function safeUrl(src) {
  const s = String(src || '').trim();
  if (!s) return '';
  if (/^\//.test(s) && !/^\/\//.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

/**
 * 把第三方视频页地址转换成可嵌入的播放器地址。
 * 仅支持白名单站点，未识别的一律返回空字符串（不渲染 iframe）。
 */
function buildEmbedSrc(url) {
  const safe = safeUrl(url);
  if (!safe) return '';
  let m;
  // 哔哩哔哩：普通播放页 / 短链 / 播放器地址
  m = safe.match(/bilibili\.com\/video\/(BV[0-9A-Za-z]+)/i);
  if (m) return `https://player.bilibili.com/player.html?bvid=${m[1]}&autoplay=0&high_quality=1&danmaku=0`;
  m = safe.match(/b23\.tv\/([0-9A-Za-z]+)/i);
  if (m) return `https://player.bilibili.com/player.html?bvid=${m[1]}&autoplay=0`;
  m = safe.match(/player\.bilibili\.com\/player\.html\?([^#]+)/i);
  if (m) return `https://player.bilibili.com/player.html?${m[1]}`;
  // YouTube
  m = safe.match(/youtube\.com\/watch\?[^#]*v=([0-9A-Za-z_-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = safe.match(/youtu\.be\/([0-9A-Za-z_-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  // Vimeo
  m = safe.match(/vimeo\.com\/(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return '';
}

/** 渲染视频播放器（自带说明文字时带 figcaption） */
function renderVideo(src, caption) {
  const safe = safeUrl(src);
  if (!safe) return '';
  const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '';
  return (
    `<figure class="video-embed">` +
      `<div class="video-frame">` +
        `<video src="${safe}" controls preload="metadata" playsinline></video>` +
      `</div>` +
      cap +
    `</figure>`
  );
}

/**
 * 行内视频：出现在段落中间时使用。
 * <figure> 是块级元素，塞进 <p> 会被浏览器拆开，因此行内只输出播放器本身。
 */
function renderVideoInline(src) {
  const safe = safeUrl(src);
  if (!safe) return '';
  return `<video class="video-inline" src="${safe}" controls preload="metadata" playsinline></video>`;
}

/** 渲染第三方视频嵌入（iframe） */
function renderEmbed(src, caption) {
  const embed = buildEmbedSrc(src);
  if (!embed) return '';
  const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : '';
  return (
    `<figure class="video-embed is-embed">` +
      `<div class="video-frame">` +
        `<iframe src="${embed}" allowfullscreen scrolling="no" frameborder="0" ` +
          `allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" ` +
          `referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>` +
      `</div>` +
      cap +
    `</figure>`
  );
}

/**
 * 解析一个视频标记，返回 HTML 片段；不是视频标记则返回空字符串。
 * 支持：
 *   !video[说明](url)
 *   !embed[说明](url)
 *   ![说明](url)  且 url 是视频扩展名
 */
function matchVideo(text) {
  let m = String(text).match(/^!video\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
  if (m) return renderVideo(m[2], m[1] || m[3] || '');
  m = String(text).match(/^!embed\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
  if (m) return renderEmbed(m[2], m[1] || m[3] || '');
  m = String(text).match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
  if (m && isVideoUrl(m[2])) return renderVideo(m[2], m[1] || m[3] || '');
  return '';
}

function inline(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, (_, s) => `<strong>${s}</strong>`);
  out = out.replace(/\*([^*]+)\*/g, (_, s) => `<em>${s}</em>`);
  // 行内视频标记：!video[说明](地址) —— 段落中间出现时只输出播放器本身
  out = out.replace(/!video\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, src) => renderVideoInline(src));
  // 图片：![alt](src) —— 放在链接处理之前，避免 alt 中的方括号干扰
  // 若地址是视频文件（.mp4/.webm/...），自动渲染为播放器而非图片
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) => {
    const safe = safeUrl(src);
    if (!safe) return '';
    if (isVideoUrl(src)) return renderVideoInline(src);
    const t = title ? ` title="${title}"` : '';
    return `<img src="${safe}" alt="${alt}"${t} loading="lazy" decoding="async">`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safe = safeUrl(href) || '#';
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
  const usedIds = {};

  const closeList = () => {
    if (listType) { html.push(`</${listType}>`); listType = null; }
  };

  // 保证锚点 ID 唯一
  const uniqueId = (base) => {
    let id = base || 'section';
    let n = 2;
    while (usedIds[id]) { id = base + '-' + n; n++; }
    usedIds[id] = true;
    return id;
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

    // 分隔线：--- 或 *** 或 ___
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      closeList();
      html.push('<hr>');
      continue;
    }

    // 独占一行的视频标记：渲染为块级播放器，不包在 <p> 里
    const video = matchVideo(line.trim());
    if (video) {
      closeList();
      html.push(video);
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 1, 6);
      const raw = h[2].replace(/[*_`]/g, '').trim();
      const id = uniqueId(slugify(raw));
      html.push(
        `<h${level} id="${id}">${inline(h[2])}` +
        `<a class="anchor" href="#${id}" aria-label="链接到此标题">#</a></h${level}>`
      );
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
window.slugify = slugify;
window.isVideoUrl = isVideoUrl;
window.safeUrl = safeUrl;
window.renderVideo = renderVideo;
window.renderVideoInline = renderVideoInline;
window.renderEmbed = renderEmbed;
window.buildEmbedSrc = buildEmbedSrc;
