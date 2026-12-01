// 北岸随笔 · 轻量 Markdown 渲染器（无外部依赖）
// 支持：标题（含锚点）、段落、列表、引用、代码块（语法高亮）、表格、
//       分隔线、图片、链接、视频、视频嵌入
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

/* ---------- 语法高亮 ---------- */

/**
 * 轻量代码高亮器：按语言用正则给 token 分类，再包 <span class="tok-xxx">。
 * 只做词法层面的着色，不构建完整 AST —— 对展示型代码足够，且零依赖、零构建。
 * 注意：必须先转义 HTML，再着色，否则代码里的尖括号会破坏结构。
 */
const HL_RULES = {
  js: {
    keywords: 'const let var function return if else for while do break continue new class extends super this typeof instanceof await async yield import export from default try catch finally throw switch case delete in of null undefined true false void static get set',
    lineComment: '//',
    blockComment: true,
    strings: true,
    template: true,
  },
  ts: {
    keywords: 'const let var function return if else for while do break continue new class extends implements interface type enum namespace export import from default try catch finally throw switch case delete in of null undefined true false void readonly public private protected static abstract as satisfies keyof infer',
    lineComment: '//',
    blockComment: true,
    strings: true,
    template: true,
  },
  py: {
    keywords: 'def class return if elif else for while break continue import from as pass raise try except finally with lambda None True False and or not in is global nonlocal yield assert async await',
    lineComment: '#',
    blockComment: false,
    strings: true,
  },
  sh: {
    keywords: 'if then else elif fi for while do done case esac function return export local echo cd ls git npm node curl wget mkdir rm cp mv source',
    lineComment: '#',
    blockComment: false,
    strings: true,
  },
};

// 各语言的别名归一化
const HL_ALIAS = {
  javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js',
  typescript: 'ts', tsx: 'ts',
  python: 'py', py3: 'py',
  bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh', terminal: 'sh',
  yml: 'yaml',
};

/**
 * 生成某语言的 token 匹配顺序。
 * 注意：JS 正则不允许重复的命名捕获组，因此这里全部使用匿名组，
 * 再用捕获组序号（而非组名）判断 token 类别。
 */
function buildTokenPattern(lang) {
  const rule = HL_RULES[lang];
  if (!rule) return null;
  const parts = [];
  // 记录每个分支对应的类别，序号与捕获组序号一一对应
  const kinds = [];
  const push = (pattern, kind) => {
    parts.push('(' + pattern + ')');
    kinds.push(kind);
  };

  if (rule.lineComment) {
    push(rule.lineComment === '#' ? '#[^\\n]*' : '//[^\\n]*', 'com');
  }
  if (rule.blockComment) {
    push('/\\*[\\s\\S]*?\\*/', 'com');
  }
  if (rule.strings) {
    push('"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'', 'str');
  }
  if (rule.template) {
    push('`(?:[^`\\\\]|\\\\.)*`', 'str');
  }
  push('\\b(?:0x[0-9a-fA-F]+|\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)\\b', 'num');
  push('\\b(?:' + rule.keywords.split(/\s+/).join('|') + ')\\b', 'key');
  push('\\b[A-Za-z_$][\\w$]*(?=\\s*\\()', 'fn');
  push('[+\\-*/%=<>!&|^~?:]+', 'op');

  return { re: new RegExp(parts.join('|'), 'g'), kinds: kinds };
}

// 每种语言的编译结果缓存，避免重复构造正则
const HL_CACHE = {};

/** 对一段代码做语法高亮 */
function highlightCode(code, langRaw) {
  const lang = HL_ALIAS[String(langRaw || '').toLowerCase()] || String(langRaw || '').toLowerCase();
  if (!lang || !HL_RULES[lang]) return escapeHtml(code);

  if (!HL_CACHE[lang]) HL_CACHE[lang] = buildTokenPattern(lang);
  const entry = HL_CACHE[lang];
  if (!entry) return escapeHtml(code);
  const re = entry.re;

  let out = '';
  let last = 0;
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    if (m.index > last) out += escapeHtml(code.slice(last, m.index));
    // 找到命中的分支：捕获组序号 → 类别
    let kind = 'op';
    for (let i = 0; i < entry.kinds.length; i++) {
      if (m[i + 1] !== undefined) { kind = entry.kinds[i]; break; }
    }
    out += `<span class="tok-${kind}">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
    // 防止零长度匹配导致死循环
    if (m[0].length === 0) re.lastIndex++;
  }
  out += escapeHtml(code.slice(last));
  return out;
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

/* ---------- 行内解析 ---------- */

function inline(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, (_, s) => `<strong>${s}</strong>`);
  out = out.replace(/\*([^*]+)\*/g, (_, s) => `<em>${s}</em>`);
  out = out.replace(/~~([^~]+)~~/g, (_, s) => `<del>${s}</del>`);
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

/* ---------- 表格 ---------- */

/** 解析 Markdown 表格块，返回 HTML 或空字符串 */
function renderTable(rows) {
  if (!rows || rows.length < 2) return '';
  const cells = (line) => {
    const t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map((c) => c.trim());
  };
  const header = cells(rows[0]);
  const aligns = cells(rows[1]).map((c) => {
    if (/^:-+:$/.test(c)) return 'center';
    if (/^-+:$/.test(c)) return 'right';
    if (/^:-+/.test(c)) return 'left';
    return '';
  });
  const body = rows.slice(2).map((line) => cells(line));
  const th = header
    .map((h, i) => `<th${aligns[i] ? ` style="text-align:${aligns[i]}"` : ''}>${inline(h)}</th>`)
    .join('');
  const tb = body
    .map(
      (row) =>
        '<tr>' +
        row
          .map((c, i) => `<td${aligns[i] ? ` style="text-align:${aligns[i]}"` : ''}>${inline(c)}</td>`)
          .join('') +
        '</tr>'
    )
    .join('');
  return (
    '<div class="table-wrap"><table>' +
    `<thead><tr>${th}</tr></thead>` +
    `<tbody>${tb}</tbody>` +
    '</table></div>'
  );
}

/* ---------- 代码块 ---------- */

/** 渲染带语言标注与复制按钮的代码块 */
function renderCodeBlock(code, lang) {
  const label = lang ? String(lang) : 'code';
  return (
    '<div class="code-block">' +
      '<div class="code-head">' +
        `<span class="code-lang">${escapeHtml(label)}</span>` +
        '<button type="button" class="code-copy" aria-label="复制代码">' +
          '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M10.5 3.5h-7a1 1 0 0 0-1 1v7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>' +
          '<span>复制</span>' +
        '</button>' +
      '</div>' +
      `<pre><code class="lang-${escapeHtml(label)}">${highlightCode(code, lang)}</code></pre>` +
    '</div>'
  );
}

/* ---------- 主渲染函数 ---------- */

/**
 * 渲染 Markdown。
 * @param {string} md  Markdown 源码
 * @param {object} opts { toc: boolean } —— 为 true 时把标题树挂到 window.__mdToc
 */
function renderMarkdown(md, opts) {
  // 容错：把字面量 "\n"（反斜杠+n）还原为真实换行，
  // 避免从外部粘贴的内容整篇挤成一行。
  const source = String(md || '').replace(/\\n/g, '\n');
  const lines = source.split(/\r?\n/);
  const html = [];
  let inCode = false;
  let codeBuf = [];
  let codeLang = '';
  let listType = null;
  const usedIds = {};

  // 目录数据
  const toc = [];
  const wantToc = opts && opts.toc;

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

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 代码块围栏：```lang
    const fence = line.match(/^```\s*([A-Za-z0-9_+-]*)\s*$/);
    if (fence) {
      if (inCode) {
        html.push(renderCodeBlock(codeBuf.join('\n'), codeLang));
        codeBuf = [];
        codeLang = '';
        inCode = false;
      } else {
        closeList();
        inCode = true;
        codeLang = fence[1] || '';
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

    // 表格：当前行是 |...| 且下一行是分隔行
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      closeList();
      const rows = [];
      let j = i;
      while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j])) {
        rows.push(lines[j]);
        j++;
      }
      html.push(renderTable(rows));
      i = j - 1;
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 1, 6);
      const raw = h[2].replace(/[*_`]/g, '').trim();
      const id = uniqueId(slugify(raw));
      if (wantToc && level >= 2 && level <= 4) {
        toc.push({ id, text: raw, level });
      }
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
  if (inCode && codeBuf.length) html.push(renderCodeBlock(codeBuf.join('\n'), codeLang));
  closeList();

  if (wantToc) window.__mdToc = toc;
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
window.highlightCode = highlightCode;
{"path":"f5d269694918e15f9598cfd565b073480b59316d","mode":"100644","type":"blob"}
