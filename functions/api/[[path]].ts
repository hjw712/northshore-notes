// 北岸随笔 · Cloudflare Pages Functions API
// 路由：/api/* 全部由本文件处理（functions/api/[[path]].ts）
//
// 公开接口
//   GET    /api/settings            全站设置（文案 + 外观）
//   GET    /api/posts               已发布文章列表
//   GET    /api/posts/:slug         文章详情（浏览量 +1）
//   GET    /api/img/:key            从 R2 读取图片
//   GET    /api/video/:key          从 R2 读取视频（支持 Range 分片）
//   POST   /api/auth/login          管理员登录
//   POST   /api/auth/logout         退出登录
//
// 管理接口（需 Cookie 会话）
//   GET    /api/admin/check         会话检查
//   GET    /api/admin/settings      读取设置
//   PUT    /api/admin/settings      保存设置
//   GET    /api/admin/posts         全部文章（含草稿）
//   POST   /api/admin/posts         新建文章
//   PUT    /api/admin/posts/:id     更新文章
//   DELETE /api/admin/posts/:id     删除文章
//   GET    /api/admin/media         媒体库列表
//   POST   /api/admin/upload        上传图片 / 视频到 R2
//   DELETE /api/admin/media/:id     删除媒体（R2 + D1）

interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
  /** R2 桶绑定，用于存放上传的图片 */
  IMAGES: R2Bucket;
}

interface PostRow {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string;
  read_time: number;
  published: number;
  pinned: number;
  views: number;
  cover_image: string;
  word_count: number;
  created_at: string;
  updated_at: string;
}

interface MediaRow {
  id: number;
  key: string;
  filename: string;
  content_type: string;
  size: number;
  width: number;
  height: number;
  url: string;
  kind: string;
  duration: number;
  created_at: string;
}

const COOKIE_NAME = 'nb_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

/** 单张图片大小上限：8 MB */
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** 单个视频大小上限：100 MB（受 Cloudflare Pages 单次请求体上限约束） */
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

/** 允许上传的图片类型 → 文件扩展名 */
const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

/** 允许上传的视频类型 → 文件扩展名 */
const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/ogg': 'ogv',
  'video/x-msvideo': 'avi',
};

/**
 * 校验文件头是否真的是视频容器。
 * 浏览器的 Content-Type 可以被伪造，只信 MIME 会让任意文件（哪怕是 HTML）
 * 以视频形式落库并在站点上分发，因此这里按容器格式做魔数比对。
 */
function looksLikeVideo(buf: ArrayBuffer, type: string): boolean {
  const b = new Uint8Array(buf);
  if (b.length < 12) return false;
  const ascii = (offset: number, len: number) =>
    String.fromCharCode(...Array.from(b.slice(offset, offset + len)));

  // MP4 / MOV / M4V：第 4-8 字节是 'ftyp'
  if (type === 'video/mp4' || type === 'video/quicktime' || type === 'video/x-m4v') {
    return ascii(4, 4) === 'ftyp';
  }
  // WebM / Matroska：EBML 魔数 0x1A45DFA3
  if (type === 'video/webm') {
    return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  }
  // OGG：'OggS'
  if (type === 'video/ogg') {
    return ascii(0, 4) === 'OggS';
  }
  // AVI：'RIFF' .... 'AVI '
  if (type === 'video/x-msvideo') {
    return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'AVI ';
  }
  return false;
}

/**
 * 校验文件头是否真的是图片。
 * 与视频同理：MIME 由浏览器上报，可被伪造，
 * 这里按各格式的固定魔数比对，阻止 HTML/SVG 脚本伪装成图片落库。
 */
function looksLikeImage(buf: ArrayBuffer, type: string): boolean {
  const b = new Uint8Array(buf);
  if (b.length < 4) return false;
  const ascii = (offset: number, len: number) =>
    String.fromCharCode(...Array.from(b.slice(offset, offset + len)));

  switch (type) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return ascii(0, 8) === '\x89PNG\r\n\x1a\n';
    case 'image/gif':
      return ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a';
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
    case 'image/avif':
      return ascii(4, 4) === 'ftyp' && ascii(8, 4).indexOf('avif') >= 0;
    case 'image/svg+xml': {
      const head = new TextDecoder('utf-8', { fatal: false })
        .decode(new Uint8Array(buf).slice(0, 1024))
        .trim();
      return /^<(\?xml|svg|!DOCTYPE\s+svg)/i.test(head) || /<svg[\s>]/i.test(head);
    }
    default:
      return false;
  }
}

// 全站默认设置：所有页面的可编辑文案与外观配置。
// 存于 settings 表的记录覆盖此处的默认值；表中不存在的键回落至此。
const DEFAULT_SETTINGS: Record<string, string> = {
  // 品牌
  site_name: '北岸随笔',
  site_title: '北岸随笔 · 把思考写下来',
  site_meta_description: '关于技术、产品与日常的长期记录。',
  author_name: '黄建文',
  // 导航
  nav_home: '首页',
  nav_archive: '归档',
  nav_tags: '标签',
  nav_about: '关于',
  nav_search: '搜索',
  // 页脚
  footer_left: '© 2026 北岸随笔',
  footer_right: '由 Cloudflare Pages 提供托管',
  // 首页首屏
  home_eyebrow: 'TECH · LIFE · NOTES',
  home_title: '把思考写下来，让时间给出答案',
  home_desc: '关于技术、产品与日常的长期记录。不追热点，只留下经得起回看的内容。',
  home_author: '黄建文',
  // 首页侧栏
  home_about_title: '关于',
  home_about_text: '一个记录长期思考的地方。写给未来的自己，也写给恰好路过的人。',
  home_tags_title: '标签',
  home_archive_title: '归档',
  home_featured_title: '精选',
  home_latest_title: '最新文章',
  home_categories_title: '分类',
  home_subscribe_title: '订阅',
  home_subscribe_text: '新文章发布时通过 RSS 订阅，不错过任何更新。',
  // 归档页
  archive_title: '归档',
  archive_desc: '按时间排列的全部文章。',
  // 标签页
  tags_title: '标签',
  tags_desc: '按主题浏览全部文章。',
  // 关于页
  about_title: '关于',
  about_desc: '一个记录长期思考的地方。',
  about_body: [
    '这里写技术、产品，也写一些暂时归不进任何类别的想法。更新不频繁，但每篇都经过重新阅读才发布。',
    '',
    '## 写什么',
    '',
    '技术文章聚焦实际做过的项目，记录决定背后的理由和取舍，而不是复述文档。产品相关的文字关注成本、边界和适用条件。随笔部分则更随意一些，主要留给那些还没形成结论的思考。',
    '',
    '## 为什么不追热点',
    '',
    '热点信息的半衰期太短，写完往往就已经过时。我更愿意写那些半年后仍然成立的内容：一个架构选择的依据，一次迁移中踩过的坑，一个反复验证过的判断方法。',
    '',
    '## 联系方式',
    '',
    '如果你想讨论某篇文章，可以通过 GitHub 仓库提交 Issue。虽然不一定每条都会回复，但所有反馈都会读到。',
  ].join('\n'),
  // 文章页
  post_back_text: '← 返回首页',
  post_toc_title: '目录',
  post_related_title: '相关文章',
  post_share_title: '分享',
  // —— 外观配置 ——
  accent_color: '#2563eb',      // 主色调
  theme_mode: 'auto',           // light | dark | auto（默认跟随系统）
  theme_stamp: '',              // 主题模式版本戳：变更时用于重置访客本机偏好
  logo_image: '',               // 站点 Logo 图片 URL
  favicon_image: '',            // 站点图标 URL
  hero_image: '',               // 首页首屏背景图 URL
  show_view_count: 'on',        // on | off
  show_read_time: 'on',         // on | off
  show_toc: 'on',               // on | off —— 文章页目录
  show_related: 'on',           // on | off —— 文章页相关推荐
  show_share: 'on',             // on | off —— 文章页分享按钮
  show_code_copy: 'on',         // on | off —— 代码块复制按钮
  show_author: 'on',            // on | off —— 显示作者署名
  // 社交与联系方式
  social_github: '',
  social_email: '',
  social_weibo: '',
  social_x: '',
};

// theme_stamp 由服务端在主题模式变更时自动维护，不接受客户端写入
const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS).filter((k) => k !== 'theme_stamp');

/** 设置项的中文分组与说明，供后台渲染与前端提示 */
const SETTING_GROUPS: { title: string; hint: string; keys: string[] }[] = [
  { title: '全站品牌', hint: '站点名称会出现在左上角与页脚。', keys: ['site_name', 'site_title', 'site_meta_description', 'author_name'] },
  { title: '导航菜单', hint: '留空表示回落到默认文字。', keys: ['nav_home', 'nav_archive', 'nav_tags', 'nav_about', 'nav_search'] },
  { title: '页脚', hint: '所有页面共用的页脚文案。', keys: ['footer_left', 'footer_right'] },
  { title: '首页首屏', hint: '首屏的大标题与介绍文字。', keys: ['home_eyebrow', 'home_title', 'home_desc', 'home_author'] },
  { title: '首页分区', hint: '首页各个区块的标题。', keys: ['home_featured_title', 'home_latest_title', 'home_categories_title', 'home_subscribe_title', 'home_subscribe_text'] },
  { title: '首页侧栏', hint: '右侧三个小栏目。', keys: ['home_about_title', 'home_about_text', 'home_tags_title', 'home_archive_title'] },
  { title: '归档页', hint: '', keys: ['archive_title', 'archive_desc'] },
  { title: '标签页', hint: '', keys: ['tags_title', 'tags_desc'] },
  { title: '关于页', hint: '正文支持 Markdown。', keys: ['about_title', 'about_desc', 'about_body'] },
  { title: '文章页', hint: '', keys: ['post_back_text', 'post_toc_title', 'post_related_title', 'post_share_title'] },
  { title: '外观主题', hint: '主色调支持任意十六进制颜色；主题模式可设为跟随系统。', keys: ['accent_color', 'theme_mode'] },
  { title: '图片资源', hint: '在「媒体库」上传后，从设置里选择图片。', keys: ['logo_image', 'favicon_image', 'hero_image'] },
  { title: '显示选项', hint: '控制列表中是否显示浏览量、阅读时长、目录、相关推荐等功能。', keys: ['show_view_count', 'show_read_time', 'show_toc', 'show_related', 'show_share', 'show_code_copy', 'show_author'] },
  { title: '社交链接', hint: '填写完整链接后显示在页脚，留空则隐藏。', keys: ['social_github', 'social_email', 'social_weibo', 'social_x'] },
];


function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

function fail(message: string, status = 400) {
  return json({ ok: false, error: message }, status);
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return toHex(sig);
}

async function makeToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = String(exp);
  const sig = await hmac(secret, payload);
  return `${payload}.${sig}`;
}

async function verifyToken(secret: string, token: string | undefined): Promise<boolean> {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await hmac(secret, payload);
  if (sig.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function getCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

function cookieHeader(token: string): string {
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}`;
}

/** 解析文章标签：优先按 JSON 数组解析，兼容旧的逗号分隔格式 */
function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) return parsed.map((t) => String(t));
  } catch {
    /* 落到逗号分隔分支 */
  }
  return String(raw || '').split(',').map((t) => t.trim()).filter(Boolean);
}

/** XML 文本转义，用于 RSS / sitemap */
function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function publicPost(row: PostRow, withContent = false) {
  const tags = parseTags(row.tags);
  const base = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    tags,
    readTime: row.read_time,
    published: Boolean(row.published),
    pinned: Boolean(row.pinned),
    views: row.views,
    coverImage: row.cover_image || '',
    wordCount: row.word_count || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (withContent) return { ...base, content: row.content };
  return base;
}

function publicMedia(row: MediaRow) {
  const kind = row.kind || (String(row.content_type || '').startsWith('video/') ? 'video' : 'image');
  return {
    id: row.id,
    key: row.key,
    filename: row.filename,
    contentType: row.content_type,
    size: row.size,
    width: row.width,
    height: row.height,
    url: row.url,
    kind,
    duration: row.duration || 0,
    createdAt: row.created_at,
  };
}

/** 合并数据库覆盖项与默认值 */
async function readSettings(env: Env): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const merged: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of results as { key: string; value: string }[]) {
    if (Object.prototype.hasOwnProperty.call(merged, row.key)) merged[row.key] = row.value;
  }
  return merged;
}

/**
 * 统计字数：中文按字、西文按词。
 * 与前端 assets/js/site.js 的 countWords() 保持一致，用于「N 分钟读完 (大约 M 个字)」。
 */
function countWords(text: string): number {
  const str = String(text || '');
  const cjk = (str.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  const latin = (str.replace(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

/**
 * 从 PNG / JPEG / GIF / WebP 头部解析图片尺寸，用于前端预留占位高度，避免布局抖动。
 * 解析失败返回 0×0，不影响上传。
 */
function readImageSize(buf: ArrayBuffer, type: string): { width: number; height: number } {
  const view = new DataView(buf);
  try {
    // SVG: 从 width/height 属性或 viewBox 推断尺寸
    if (type === 'image/svg+xml') {
      const head = new TextDecoder('utf-8', { fatal: false })
        .decode(new Uint8Array(buf).slice(0, 4096));
      const svgTag = head.match(/<svg\b[^>]*>/i);
      if (svgTag) {
        const tag = svgTag[0];
        const num = (re: RegExp) => {
          const m = tag.match(re);
          if (!m) return 0;
          const v = parseFloat(m[1]);
          return Number.isFinite(v) ? Math.round(v) : 0;
        };
        let w = num(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
        let h = num(/\bheight\s*=\s*["']\s*([\d.]+)/i);
        if (!w || !h) {
          const vb = tag.match(/\bviewBox\s*=\s*["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
          if (vb) {
            if (!w) w = Math.round(parseFloat(vb[3]));
            if (!h) h = Math.round(parseFloat(vb[4]));
          }
        }
        return { width: w, height: h };
      }
      return { width: 0, height: 0 };
    }
    // PNG: 8 字节签名 + IHDR
    if (type === 'image/png' && view.byteLength > 24) {
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    // GIF: 逻辑屏幕描述符
    if (type === 'image/gif' && view.byteLength > 10) {
      return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
    }
    // WebP (VP8X / VP8L / VP8)
    if (type === 'image/webp' && view.byteLength > 30) {
      const fourcc = String.fromCharCode(
        view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11)
      );
      if (fourcc === 'VP8X') {
        const w = 1 + (view.getUint8(24) | (view.getUint8(25) << 8) | (view.getUint8(26) << 16));
        const h = 1 + (view.getUint8(27) | (view.getUint8(28) << 8) | (view.getUint8(29) << 16));
        return { width: w, height: h };
      }
      if (fourcc === 'VP8 ') {
        return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
      }
      if (fourcc === 'VP8L') {
        const b = view.getUint8(21), c = view.getUint8(22), d = view.getUint8(23);
        return { width: (c & 0x3f) + 1, height: (((b & 0x0f) << 10) | (c >> 6) << 6 | (d >> 2) & 0x3f) + 1 };
      }
    }
    // JPEG: 逐段扫描 SOFn 标记
    if (type === 'image/jpeg') {
      let offset = 2;
      while (offset + 9 < view.byteLength) {
        if (view.getUint8(offset) !== 0xff) { offset++; continue; }
        const marker = view.getUint8(offset + 1);
        // SOF0-SOF3, SOF5-SOF7, SOF9-SOF11, SOF13-SOF15
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
        }
        const segLen = view.getUint16(offset + 2);
        if (segLen <= 0) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    // 解析异常忽略，返回 0×0
  }
  return { width: 0, height: 0 };
}

/** 生成安全的对象键：<prefix>/YYYY/MM/<uuid>.<ext> */
function buildObjectKey(ext: string, prefix = 'uploads'): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}/${y}/${m}/${rand}.${ext}`;
}

/** R2 对象键只允许安全字符，避免路径穿越 */
function isSafeKey(key: string): boolean {
  return /^[a-zA-Z0-9/_.-]+$/.test(key) && !key.includes('..');
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  const pathArr = params.path;
  const rest = Array.isArray(pathArr) ? pathArr.join('/') : (pathArr || '');
  const segments = rest.split('/').filter(Boolean);

  try {
    // ===== 公开接口 =====

    // GET /api/settings —— 全站设置（公开，供前台页面渲染）
    if (segments.length === 1 && segments[0] === 'settings' && method === 'GET') {
      return json({ ok: true, settings: await readSettings(env), groups: SETTING_GROUPS });
    }

    // GET /api/img/:key —— 从 R2 读取图片
    if (segments.length >= 2 && segments[0] === 'img' && method === 'GET') {
      const key = segments.slice(1).join('/');
      if (!isSafeKey(key)) return new Response('Bad key', { status: 400 });
      const object = await env.IMAGES.get(key);
      if (!object) return new Response('Not found', { status: 404 });
      const headers = new Headers();
      headers.set('content-type', object.httpMetadata?.contentType || 'application/octet-stream');
      headers.set('cache-control', 'public, max-age=31536000, immutable');
      headers.set('x-content-type-options', 'nosniff');
      // SVG 可能包含脚本，禁用其一切外部能力，阻断 XSS
      if ((object.httpMetadata?.contentType || '') === 'image/svg+xml') {
        headers.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      }
      return new Response(object.body, { headers });
    }

    // GET /api/video/:key —— 从 R2 读取视频
    // 支持 HTTP Range：浏览器才能拖动进度条、按需拉取分片，
    // 而不必一次性下载整个文件（视频普遍有几十 MB）。
    if (segments.length >= 2 && segments[0] === 'video' && method === 'GET') {
      const key = segments.slice(1).join('/');
      if (!isSafeKey(key)) return new Response('Bad key', { status: 400 });

      // head 拿到总大小与类型，不消耗对象体
      const meta = await env.IMAGES.head(key);
      if (!meta) return new Response('Not found', { status: 404 });
      const total = meta.size;
      const contentType = meta.httpMetadata?.contentType || 'video/mp4';

      const baseHeaders = new Headers();
      baseHeaders.set('content-type', contentType);
      baseHeaders.set('accept-ranges', 'bytes');
      baseHeaders.set('x-content-type-options', 'nosniff');
      baseHeaders.set('cache-control', 'public, max-age=31536000, immutable');

      const rangeHeader = request.headers.get('range') || '';
      const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);

      // 无 Range 或 Range 格式非法 → 返回完整对象
      if (!match || (!match[1] && !match[2])) {
        const object = await env.IMAGES.get(key);
        if (!object) return new Response('Not found', { status: 404 });
        baseHeaders.set('content-length', String(total));
        return new Response(object.body, { status: 200, headers: baseHeaders });
      }

      let start: number;
      let end: number;
      if (match[1] === '') {
        // 后缀范围：bytes=-N 表示最后 N 字节
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          baseHeaders.set('content-range', `bytes */${total}`);
          return new Response(null, { status: 416, headers: baseHeaders });
        }
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = Number(match[1]);
        end = match[2] === '' ? total - 1 : Number(match[2]);
      }

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
        baseHeaders.set('content-range', `bytes */${total}`);
        return new Response(null, { status: 416, headers: baseHeaders });
      }
      end = Math.min(end, total - 1);

      const length = end - start + 1;
      const ranged = await env.IMAGES.get(key, { range: { offset: start, length } });
      if (!ranged) return new Response('Not found', { status: 404 });

      baseHeaders.set('content-range', `bytes ${start}-${end}/${total}`);
      baseHeaders.set('content-length', String(length));
      return new Response(ranged.body, { status: 206, headers: baseHeaders });
    }

    // GET /api/posts —— 已发布文章列表（置顶优先，其次按时间倒序）
    if (segments.length === 1 && segments[0] === 'posts' && method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM posts WHERE published = 1 ORDER BY pinned DESC, created_at DESC'
      ).all();
      return json({ ok: true, posts: (results as PostRow[]).map((r) => publicPost(r)) });
    }

    // GET /api/posts/related/:slug —— 相关文章（按共同标签数量排序）
    if (segments.length === 3 && segments[0] === 'posts' && segments[1] === 'related' && method === 'GET') {
      const slug = decodeURIComponent(segments[2]);
      const current = await env.DB.prepare('SELECT * FROM posts WHERE slug = ?')
        .bind(slug).first<PostRow>();
      if (!current) return fail('文章不存在', 404);

      const { results } = await env.DB.prepare(
        'SELECT * FROM posts WHERE published = 1 AND slug != ? ORDER BY pinned DESC, created_at DESC LIMIT 40'
      ).bind(slug).all();

      const currentTags = new Set(parseTags(current.tags));
      const scored = (results as PostRow[])
        .map((r) => {
          const t = parseTags(r.tags);
          const shared = t.filter((x) => currentTags.has(x)).length;
          const sameCat = r.category && r.category === current.category ? 1 : 0;
          return { row: r, score: shared * 2 + sameCat };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || (b.row.created_at > a.row.created_at ? 1 : -1))
        .slice(0, 4)
        .map((x) => publicPost(x.row));

      // 标签匹配不足时，用最新文章兜底，保证推荐位不空
      const fallback = scored.length ? scored : (results as PostRow[])
        .slice(0, 3).map((r) => publicPost(r));
      return json({ ok: true, posts: fallback });
    }

    // GET /api/search?q= —— 标题 / 摘要 / 正文 / 标签 全文搜索
    if (segments.length === 1 && segments[0] === 'search' && method === 'GET') {
      const q = (new URL(request.url).searchParams.get('q') || '').trim();
      if (!q) return json({ ok: true, posts: [], query: '' });
      const { results } = await env.DB.prepare(
        `SELECT * FROM posts WHERE published = 1 AND (
           title LIKE ?1 OR excerpt LIKE ?1 OR content LIKE ?1 OR category LIKE ?1 OR tags LIKE ?1
         ) ORDER BY pinned DESC, created_at DESC LIMIT 50`
      ).bind(`%${q}%`).all();
      const hits = (results as PostRow[]).map((r) => {
        const p = publicPost(r);
        const pTags = parseTags(r.tags);
        const lower = q.toLowerCase();
        const hitTag = pTags.find((t) => t.toLowerCase().includes(lower));

        // 命中片段：优先从正文里截取关键词周边文本；摘要次之
        // 清洗顺序很重要：先去代码块 / 表格行，再去列表与标题符号，
        // 否则摘要里会残留「| 用法 | 存储 |」这类表格竖线。
        const plain = (r.content || '')
          .replace(/```[\s\S]*?```/g, ' ')        // 代码块
          .replace(/^\s*\|.*\|?\s*$/gm, ' ')      // Markdown 表格行
          .replace(/^\s*#{1,6}\s+/gm, '')         // 标题符号
          .replace(/^\s*[-*+]\s+/gm, '')         // 无序列表符号
          .replace(/^\s*\d+\.\s+/gm, '')         // 有序列表符号
          .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')  // 图片
          .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')// 链接只保留文字
          .replace(/[*`>]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const src = plain || String(r.excerpt || '').replace(/\s+/g, ' ').trim();
        const idx = src.toLowerCase().indexOf(lower);

        let snippet = '';
        if (idx >= 0) {
          const from = Math.max(0, idx - 40);
          snippet = (from > 0 ? '…' : '') + src.slice(from, from + 160).trim() + '…';
        } else {
          // 正文里找不到（关键词只命中标签、或命中的是被清洗掉的表格行）→ 用摘要兜底
          snippet = (r.excerpt || '').trim();
        }
        return { ...p, snippet, matchedTag: hitTag || '' };
      });
      return json({ ok: true, posts: hits, query: q });
    }

    // GET /api/rss.xml —— RSS 2.0 订阅源
    if (segments.length === 1 && segments[0] === 'rss.xml' && method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM posts WHERE published = 1 ORDER BY pinned DESC, created_at DESC LIMIT 50'
      ).all();
      const { results: settingRows } = await env.DB.prepare('SELECT key, value FROM settings').all();
      const cfg: Record<string, string> = { ...DEFAULT_SETTINGS };
      for (const r of settingRows as { key: string; value: string }[]) {
        if (r.key in DEFAULT_SETTINGS) cfg[r.key] = r.value;
      }
      const origin = new URL(request.url).origin;
      const siteTitle = cfg.site_title || cfg.site_name || '博客';
      const desc = cfg.site_meta_description || '';
      const items = (results as PostRow[]).map((r) => {
        const link = `${origin}/post.html?slug=${encodeURIComponent(r.slug)}`;
        const pubDate = new Date(r.created_at).toUTCString();
        const body = (r.excerpt || '').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string));
        return `    <item>
      <title>${escapeXml(r.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${body}</description>
    </item>`;
      }).join('\n');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(siteTitle)}</title>
    <link>${escapeXml(origin)}</link>
    <description>${escapeXml(desc)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(origin)}/api/rss.xml" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>`;
      return new Response(xml, {
        headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' },
      });
    }

    // GET /api/sitemap.xml —— 站点地图
    if (segments.length === 1 && segments[0] === 'sitemap.xml' && method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT slug, updated_at, created_at FROM posts WHERE published = 1 ORDER BY created_at DESC'
      ).all();
      const origin = new URL(request.url).origin;
      const staticPaths = ['/', '/archive', '/tags', '/about', '/search'];
      const urls = staticPaths.map((p) => `  <url><loc>${escapeXml(origin + p)}</loc><changefreq>weekly</changefreq></url>`)
        .concat((results as { slug: string; updated_at: string }[]).map((r) => {
          const loc = `${origin}/post.html?slug=${encodeURIComponent(r.slug)}`;
          return `  <url><loc>${escapeXml(loc)}</loc><lastmod>${new Date(r.updated_at || r.created_at).toISOString().slice(0, 10)}</lastmod></url>`;
        })).join('\n');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
      return new Response(xml, {
        headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
      });
    }

    // GET /api/posts/:slug —— 文章详情 + 浏览量自增
    if (segments.length === 2 && segments[0] === 'posts' && method === 'GET') {
      const slug = decodeURIComponent(segments[1]);
      const row = await env.DB.prepare('SELECT * FROM posts WHERE slug = ? AND published = 1')
        .bind(slug).first<PostRow>();
      if (!row) return fail('文章不存在', 404);
      await env.DB.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').bind(row.id).run();
      return json({ ok: true, post: publicPost({ ...row, views: row.views + 1 }, true) });
    }

    // POST /api/auth/login —— 管理员登录
    if (segments.length === 2 && segments[0] === 'auth' && segments[1] === 'login' && method === 'POST') {
      const body = await request.json().catch(() => ({})) as { password?: string };
      if (!body.password) return fail('请输入密码');
      if (body.password !== env.ADMIN_PASSWORD) return fail('密码错误', 401);
      const token = await makeToken(env.SESSION_SECRET);
      return json({ ok: true }, 200, { 'set-cookie': cookieHeader(token) });
    }

    // POST /api/auth/logout —— 退出登录
    if (segments.length === 2 && segments[0] === 'auth' && segments[1] === 'logout' && method === 'POST') {
      return json({ ok: true }, 200, {
        'set-cookie': `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
      });
    }

    // ===== 管理接口（需鉴权） =====
    const isAdminRoute = segments[0] === 'admin';
    if (isAdminRoute) {
      const token = getCookie(request, COOKIE_NAME);
      const authed = await verifyToken(env.SESSION_SECRET, token);
      if (!authed) return fail('未授权', 401);

      // GET /api/admin/check
      if (segments.length === 2 && segments[1] === 'check' && method === 'GET') {
        return json({ ok: true });
      }

      // GET /api/admin/settings —— 读取设置（供后台表单填充）
      if (segments.length === 2 && segments[1] === 'settings' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
        const overrides: Record<string, string> = {};
        for (const row of results as { key: string; value: string }[]) overrides[row.key] = row.value;
        return json({
          ok: true,
          settings: await readSettings(env),
          overrides,
          defaults: DEFAULT_SETTINGS,
          groups: SETTING_GROUPS,
        });
      }

      // PUT /api/admin/settings —— 保存设置
      // 仅写入「与默认值不同」的项；显式传空字符串表示删除覆盖、回落到默认值。
      if (segments.length === 2 && segments[1] === 'settings' && method === 'PUT') {
        const b = await request.json().catch(() => ({})) as {
          settings?: Record<string, unknown>;
          reset?: string[];
        };
        const incoming = b.settings && typeof b.settings === 'object' ? b.settings : {};
        const resetList = Array.isArray(b.reset) ? b.reset : [];
        const now = new Date().toISOString();
        const statements: { sql: string; args: string[] }[] = [];

        for (const key of SETTING_KEYS) {
          const inReset = resetList.includes(key);
          const has = Object.prototype.hasOwnProperty.call(incoming, key);
          if (!inReset && !has) continue;

          let value = inReset ? '' : String(incoming[key] ?? '');
          // 留空 = 删除覆盖记录，读取时回落到默认值
          if (value.trim() === '' || value === DEFAULT_SETTINGS[key]) {
            statements.push({ sql: 'DELETE FROM settings WHERE key = ?', args: [key] });
          } else {
            statements.push({
              sql: 'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ' +
                'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
              args: [key, value, now],
            });
          }
        }
        if (statements.length) {
          await env.DB.batch(statements.map((s) => env.DB.prepare(s.sql).bind(...s.args)));
        }

        // 主题模式变更时同步版本戳。
        // 前端会比对本机缓存的戳：一旦服务端主题变过，
        // 就清除访客本机的主题选择，让新的站点默认主题立即生效。
        const themeTouched = resetList.includes('theme_mode')
          || Object.prototype.hasOwnProperty.call(incoming, 'theme_mode');
        if (themeTouched) {
          const stamp = String(Date.now());
          await env.DB.prepare(
            'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ' +
            'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
          ).bind('theme_stamp', stamp, now).run();
        }

        return json({ ok: true, updated: statements.length, settings: await readSettings(env) });
      }

      // GET /api/admin/media —— 媒体库列表
      if (segments.length === 2 && segments[1] === 'media' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY created_at DESC LIMIT 200').all();
        return json({ ok: true, media: (results as MediaRow[]).map(publicMedia) });
      }

      // POST /api/admin/upload —— 上传图片 / 视频到 R2
      if (segments.length === 2 && segments[1] === 'upload' && method === 'POST') {
        const form = await request.formData().catch(() => null);
        if (!form) return fail('请求格式错误，需要 multipart/form-data');
        const file = form.get('file');
        if (!file || typeof file === 'string') return fail('未收到文件');
        const blob = file as File;

        const type = (blob.type || '').toLowerCase();
        const isVideo = type.startsWith('video/');
        const ext = isVideo ? ALLOWED_VIDEO_TYPES[type] : ALLOWED_IMAGE_TYPES[type];

        if (!ext) {
          return fail(
            isVideo
              ? '暂不支持该视频格式，支持 MP4 / WebM / MOV / M4V / OGV'
              : '仅支持 JPG / PNG / GIF / WebP / AVIF / SVG 格式',
            415
          );
        }

        const limit = isVideo ? MAX_VIDEO_BYTES : MAX_UPLOAD_BYTES;
        if (blob.size > limit) {
          return fail(
            `文件过大（${(blob.size / 1024 / 1024).toFixed(1)} MB），上限 ${limit / 1024 / 1024} MB`,
            413
          );
        }

        const buf = await blob.arrayBuffer();
        // 校验文件头：MIME 可伪造，图片/视频魔数骗不了人
        if (isVideo && !looksLikeVideo(buf, type)) {
          return fail('文件内容不是有效的视频文件，请确认格式后再上传', 415);
        }
        if (!isVideo && !looksLikeImage(buf, type)) {
          return fail('文件内容不是有效的图片文件，请确认格式后再上传', 415);
        }
        // 视频与图片分目录存放，便于后续按前缀做缓存策略与清理
        const key = buildObjectKey(ext, isVideo ? 'videos' : 'uploads');
        const size = buf.byteLength;

        await env.IMAGES.put(key, buf, {
          httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' },
          customMetadata: { originalName: blob.name || key },
        });

        // 视频时长由前端读取 metadata 后随表单一并提交（服务端解析 moov atom 成本高且易错）
        const durationRaw = Number(form.get('duration'));
        const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw) : 0;

        const dims = isVideo ? { width: 0, height: 0 } : readImageSize(buf, type);
        const publicUrl = isVideo ? `/api/video/${key}` : `/api/img/${key}`;
        const now = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO media (key, filename, content_type, size, width, height, url, kind, duration, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          key,
          (blob.name || '').slice(0, 200),
          type,
          size,
          dims.width,
          dims.height,
          publicUrl,
          isVideo ? 'video' : 'image',
          duration,
          now
        ).run();

        const row = await env.DB.prepare('SELECT * FROM media WHERE key = ?').bind(key).first<MediaRow>();
        return json({
          ok: true,
          media: row
            ? publicMedia(row)
            : {
              key,
              url: publicUrl,
              contentType: type,
              size,
              width: dims.width,
              height: dims.height,
              kind: isVideo ? 'video' : 'image',
              duration,
            },
        });
      }

      // DELETE /api/admin/media/:id —— 删除媒体（图片或视频）
      if (segments.length === 3 && segments[1] === 'media' && method === 'DELETE') {
        const id = Number(segments[2]);
        if (!Number.isInteger(id)) return fail('无效的媒体 ID');
        const row = await env.DB.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<MediaRow>();
        if (!row) return fail('文件不存在', 404);
        await env.IMAGES.delete(row.key).catch(() => {});
        await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
        return json({ ok: true });
      }

      // GET /api/admin/posts —— 全部文章（含草稿）
      if (segments.length === 2 && segments[1] === 'posts' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
        return json({ ok: true, posts: (results as PostRow[]).map((r) => publicPost(r, true)) });
      }

      // POST /api/admin/posts —— 新建文章
      if (segments.length === 2 && segments[1] === 'posts' && method === 'POST') {
        const b = await request.json().catch(() => ({})) as Record<string, unknown>;
        const slug = String(b.slug || '').trim();
        const title = String(b.title || '').trim();
        const content = String(b.content || '');
        if (!slug || !title) return fail('slug 与标题不能为空');
        if (!/^[a-z0-9-]+$/.test(slug)) return fail('slug 仅允许小写字母、数字与连字符');
        const exist = await env.DB.prepare('SELECT id FROM posts WHERE slug = ?').bind(slug).first();
        if (exist) return fail('slug 已存在', 409);
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO posts (slug, title, excerpt, content, category, tags, read_time, published, pinned, views, cover_image, word_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
        ).bind(
          slug,
          title,
          String(b.excerpt || ''),
          content,
          String(b.category || '随笔'),
          JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
          Number(b.readTime) || 5,
          b.published ? 1 : 0,
          b.pinned ? 1 : 0,
          String(b.coverImage || ''),
          countWords(content),
          now,
          now
        ).run();
        return json({ ok: true, slug });
      }

      // PUT /api/admin/posts/:id —— 更新文章
      if (segments.length === 3 && segments[1] === 'posts' && method === 'PUT') {
        const id = Number(segments[2]);
        if (!Number.isInteger(id)) return fail('无效的文章 ID');
        const existing = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<PostRow>();
        if (!existing) return fail('文章不存在', 404);
        const b = await request.json().catch(() => ({})) as Record<string, unknown>;
        const slug = b.slug !== undefined ? String(b.slug).trim() : existing.slug;
        if (!/^[a-z0-9-]+$/.test(slug)) return fail('slug 格式不合法');
        const dup = await env.DB.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').bind(slug, id).first();
        if (dup) return fail('slug 已被其他文章占用', 409);
        await env.DB.prepare(
          `UPDATE posts SET slug=?, title=?, excerpt=?, content=?, category=?, tags=?, read_time=?, published=?, pinned=?, cover_image=?, word_count=?, updated_at=?
           WHERE id=?`
        ).bind(
          slug,
          b.title !== undefined ? String(b.title) : existing.title,
          b.excerpt !== undefined ? String(b.excerpt) : existing.excerpt,
          b.content !== undefined ? String(b.content) : existing.content,
          b.category !== undefined ? String(b.category) : existing.category,
          b.tags !== undefined ? JSON.stringify(Array.isArray(b.tags) ? b.tags : []) : existing.tags,
          b.readTime !== undefined ? Number(b.readTime) || 5 : existing.read_time,
          b.published !== undefined ? (b.published ? 1 : 0) : existing.published,
          b.pinned !== undefined ? (b.pinned ? 1 : 0) : (existing.pinned || 0),
          b.coverImage !== undefined ? String(b.coverImage) : (existing.cover_image || ''),
          b.content !== undefined ? countWords(String(b.content)) : (existing.word_count || 0),
          new Date().toISOString(),
          id
        ).run();
        return json({ ok: true, slug });
      }

      // DELETE /api/admin/posts/:id —— 删除文章
      if (segments.length === 3 && segments[1] === 'posts' && method === 'DELETE') {
        const id = Number(segments[2]);
        if (!Number.isInteger(id)) return fail('无效的文章 ID');
        await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id).run();
        return json({ ok: true });
      }

      return fail('接口不存在', 404);
    }

    return fail('接口不存在', 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`服务器错误：${message}`, 500);
  }
};
{"path":"f3a9ad4cc1403c8b4d138bab1797e2c3b6b317b1","mode":"100644","type":"blob"}
