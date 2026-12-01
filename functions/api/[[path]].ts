interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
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
  views: number;
  created_at: string;
  updated_at: string;
}

const COOKIE_NAME = 'nb_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

// 全站默认设置：所有页面的可编辑文案。
// 存于 settings 表的记录覆盖此处的默认值；表中不存在的键回落至此。
const DEFAULT_SETTINGS: Record<string, string> = {
  site_name: '北岸随笔',
  site_title: '北岸随笔 · 把思考写下来',
  site_meta_description: '关于技术、产品与日常的长期记录。',
  nav_home: '首页',
  nav_archive: '归档',
  nav_tags: '标签',
  nav_about: '关于',
  footer_left: '© 2026 北岸随笔',
  footer_right: '由 Cloudflare Pages 提供托管',
  home_eyebrow: 'TECH · LIFE · NOTES',
  home_title: '把思考写下来，让时间给出答案',
  home_desc: '关于技术、产品与日常的长期记录。不追热点，只留下经得起回看的内容。',
  home_about_title: '关于',
  home_about_text: '一个记录长期思考的地方。写给未来的自己，也写给恰好路过的人。',
  home_tags_title: '标签',
  home_archive_title: '归档',
  archive_title: '归档',
  archive_desc: '按时间排列的全部文章。',
  tags_title: '标签',
  tags_desc: '按主题浏览全部文章。',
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
  post_back_text: '← 返回首页',
};

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);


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

function publicPost(row: PostRow, withContent = false) {
  const base = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    tags: JSON.parse(row.tags || '[]'),
    readTime: row.read_time,
    published: Boolean(row.published),
    views: row.views,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (withContent) return { ...base, content: row.content };
  return base;
}

function parseSlugOrId(path: string): string {
  return decodeURIComponent(path.split('/').filter(Boolean)[0] || '');
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  const pathArr = params.path;
  const rest = Array.isArray(pathArr) ? pathArr.join('/') : (pathArr || '');
  const segments = rest.split('/').filter(Boolean);

  try {
    // GET /api/settings —— 全站设置（公开，供前台页面渲染）
    if (segments.length === 1 && segments[0] === 'settings' && method === 'GET') {
      const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
      const merged: Record<string, string> = { ...DEFAULT_SETTINGS };
      for (const row of results as { key: string; value: string }[]) {
        if (Object.prototype.hasOwnProperty.call(merged, row.key)) merged[row.key] = row.value;
      }
      return json({ ok: true, settings: merged });
    }

    // GET /api/posts —— 已发布文章列表
    if (segments.length === 1 && segments[0] === 'posts' && method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC'
      ).all();
      return json({ ok: true, posts: (results as PostRow[]).map((r) => publicPost(r)) });
    }

    // GET /api/posts/:slug —— 文章详情 + 浏览量自增
    if (segments.length === 2 && segments[0] === 'posts' && method === 'GET') {
      const slug = parseSlugOrId(segments[1]);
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

    // 以下接口均需鉴权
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
        const merged: Record<string, string> = { ...DEFAULT_SETTINGS };
        for (const row of results as { key: string; value: string }[]) {
          if (Object.prototype.hasOwnProperty.call(merged, row.key)) merged[row.key] = row.value;
        }
        return json({ ok: true, settings: merged });
      }

      // PUT /api/admin/settings —— 保存设置
      if (segments.length === 2 && segments[1] === 'settings' && method === 'PUT') {
        const b = await request.json().catch(() => ({})) as { settings?: Record<string, unknown> };
        const incoming = b.settings && typeof b.settings === 'object' ? b.settings : {};
        const now = new Date().toISOString();
        const statements: { sql: string; args: string[] }[] = [];
        for (const key of SETTING_KEYS) {
          if (!Object.prototype.hasOwnProperty.call(incoming, key)) continue;
          const value = String(incoming[key] ?? '');
          if (value.trim() === '') {
            // 留空表示回落到默认值，删除该条覆盖记录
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
        return json({ ok: true, updated: statements.length });
      }

      // GET /api/admin/posts —— 全部文章（含草稿）
      if (segments.length === 2 && segments[1] === 'posts' && method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT * FROM posts ORDER BY created_at DESC'
        ).all();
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
          `INSERT INTO posts (slug, title, excerpt, content, category, tags, read_time, published, views, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).bind(
          slug,
          title,
          String(b.excerpt || ''),
          content,
          String(b.category || '随笔'),
          JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
          Number(b.readTime) || 5,
          b.published ? 1 : 0,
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
          `UPDATE posts SET slug=?, title=?, excerpt=?, content=?, category=?, tags=?, read_time=?, published=?, updated_at=?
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
