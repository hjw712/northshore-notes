# 北岸随笔

基于 Cloudflare Pages + D1 数据库的动态博客，含 Admin 后台、在线文章编辑与浏览量统计。

## 架构

- **前端**：静态 HTML + 原生 JS，运行时从 `/api` 读取文章数据。
- **后端**：Cloudflare Pages Functions（`functions/api/[[path]].ts`），运行在边缘。
- **存储**：Cloudflare D1（SQLite），存放文章与浏览量。
- **鉴权**：单一管理员密码，登录后签发 HMAC 签名的 HttpOnly Cookie（有效期 7 天）。

## 目录结构

```
index.html              首页（动态文章列表）
post.html               文章页（?slug=xxx，动态正文 + 浏览量）
archive.html            归档页
tags.html               标签页
about.html              关于页（静态）
admin.html              管理后台（登录 + 文章管理）
functions/api/[[path]].ts   API 路由
schema.sql              D1 建表与示例数据
wrangler.toml           Pages 配置与 D1 绑定
assets/css/             样式（style.css / admin.css）
assets/js/              api.js / md.js / site.js / admin.js
```

## API 接口

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| GET | `/api/posts` | 已发布文章列表 | 否 |
| GET | `/api/posts/:slug` | 文章详情（浏览量 +1） | 否 |
| POST | `/api/auth/login` | 登录 | 否 |
| POST | `/api/auth/logout` | 退出 | 否 |
| GET | `/api/admin/check` | 会话检查 | 是 |
| GET | `/api/admin/posts` | 全部文章（含草稿） | 是 |
| POST | `/api/admin/posts` | 新建文章 | 是 |
| PUT | `/api/admin/posts/:id` | 更新文章 | 是 |
| DELETE | `/api/admin/posts/:id` | 删除文章 | 是 |

## 部署步骤

### 1. 创建 D1 数据库

在 Cloudflare 控制台进入 **Workers & Pages → D1**，创建数据库 `northshore-db`，记下 Database ID。

执行建表与示例数据：

```bash
npx wrangler d1 execute northshore-db --remote --file=./schema.sql
```

### 2. 配置密钥

在 **Pages 项目 → Settings → Environment variables** 中添加（Production 与 Preview 都加）：

- `ADMIN_PASSWORD`：管理员密码（务必替换占位值）
- `SESSION_SECRET`：至少 32 位随机字符串，用于签名会话

> 不要将真实密码或密钥提交到 Git 仓库。`wrangler.toml` 中的占位值仅用于本地结构说明。

### 3. 部署

推送代码到 GitHub 仓库后，Pages 会自动构建部署。构建配置：

- Framework preset: **None**
- Build command: 留空
- Build output directory: `/`

### 4. 绑定 D1 到 Pages

Pages 项目 → **Settings → Functions → D1 database bindings**，添加绑定：

- Variable name: `DB`
- D1 database: `northshore-db`

### 5. 初始化

访问 `/admin.html`，输入 `ADMIN_PASSWORD` 登录，即可新建、编辑、删除文章。文章正文支持 Markdown。

## 本地预览

动态功能依赖 Cloudflare 的 D1 与 Pages Functions，本地无法完整运行。纯静态页面可临时预览：

```bash
python -m http.server 8000
```

## 安全说明

- 会话使用 HMAC-SHA256 签名，密钥仅在服务端环境变量中。
- Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax`。
- 管理接口全部校验会话，未授权返回 401。
- 建议为 `/admin.html` 额外配置 Cloudflare Access 作为第二层保护。
