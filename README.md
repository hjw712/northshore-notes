# 北岸随笔

基于 Cloudflare Pages + D1 数据库的动态博客，含 Admin 后台、在线文章编辑、浏览量统计，
以及全站页面内容的可视化配置。

**线上地址**：https://northshore-notes.pages.dev
**管理后台**：https://northshore-notes.pages.dev/admin

## 架构

- **前端**：静态 HTML + 原生 JS，运行时从 `/api` 读取文章与站点设置。
- **后端**：Cloudflare Pages Functions（`functions/api/[[path]].ts`），运行在边缘。
- **存储**：Cloudflare D1（SQLite），存放文章、浏览量与站点设置。
- **鉴权**：单一管理员密码，登录后签发 HMAC 签名的 HttpOnly Cookie（有效期 7 天）。

## 目录结构

```
index.html                  首页（动态文章列表）
post.html                   文章页（?slug=xxx，动态正文 + 浏览量）
archive.html                归档页
tags.html                   标签页
about.html                  关于页（正文由后台配置，Markdown）
admin.html                  管理后台（文章管理 + 站点设置）
functions/api/[[path]].ts   API 路由
schema.sql                  D1 建表与示例数据（仅初始化用）
wrangler.toml               Pages 配置与 D1 绑定
assets/css/                 样式（style.css / admin.css）
assets/js/                  api.js / md.js / site.js / settings.js / admin.js
```

## API 接口

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| GET | `/api/posts` | 已发布文章列表 | 否 |
| GET | `/api/posts/:slug` | 文章详情（浏览量 +1） | 否 |
| GET | `/api/settings` | 全站站点设置 | 否 |
| POST | `/api/auth/login` | 登录 | 否 |
| POST | `/api/auth/logout` | 退出 | 否 |
| GET | `/api/admin/check` | 会话检查 | 是 |
| GET | `/api/admin/posts` | 全部文章（含草稿） | 是 |
| POST | `/api/admin/posts` | 新建文章 | 是 |
| PUT | `/api/admin/posts/:id` | 更新文章 | 是 |
| DELETE | `/api/admin/posts/:id` | 删除文章 | 是 |
| GET | `/api/admin/settings` | 读取站点设置 | 是 |
| PUT | `/api/admin/settings` | 保存站点设置 | 是 |

## 当前部署配置

| 项目 | 值 |
|------|-----|
| Cloudflare 账户 ID | `f90180869271bafbe510a88d85932bcf` |
| Pages 项目 | `northshore-notes` |
| GitHub 仓库 | `hjw712/northshore-notes`（main 分支，Git 集成自动部署） |
| D1 数据库 | `northshore-db` |
| D1 Database ID | `7fa44ee3-9b98-4d0f-ae65-724c03776e7f` |
| D1 绑定名 | `DB` |
| 构建命令 | 留空 |
| 输出目录 | `/`（仓库根目录） |
| Framework preset | None |

> `ADMIN_PASSWORD` 与 `SESSION_SECRET` 以 Secret 形式配置在 Pages 项目的
> Settings → Environment variables 中（Production 与 Preview 均已设置），
> 未写入仓库。需要修改密码时在该处更新并重新部署。

## 日常使用

### 写文章

1. 打开 https://northshore-notes.pages.dev/admin 并输入管理员密码。
2. 点击「新建文章」，填写 slug（小写字母、数字、连字符）、标题、摘要、分类、标签、阅读时长。
3. 正文支持 Markdown：`##` 标题、`**加粗**`、`` `代码` ``、`-` 列表、`>` 引用。
4. 选择「发布」或保存为草稿，点击保存。
5. 文章页地址为 `https://northshore-notes.pages.dev/post.html?slug=<你的slug>`。

### 修改页面内容

站点所有页面的文案都可在后台修改，无需改代码：

1. 打开后台，点击「站点设置」。
2. 按分组编辑：全站品牌、导航菜单、首页首屏、首页侧栏、归档页、标签页、关于页、文章页。
3. 关于页正文支持 Markdown；字段留空表示使用系统默认值。
4. 点击「保存设置」，刷新前台页面即可看到效果。

可配置项共 24 个，存储在 D1 的 `settings` 表（键值结构），仅保存被覆盖过的条目，
其余在服务端由默认值补齐。

### 浏览量

每次公开访问文章详情接口 `/api/posts/:slug`，D1 中对应文章的 `views` 字段 +1。
后台文章列表可查看每篇的浏览量。

### 修改密码

Cloudflare 控制台 → Workers & Pages → `northshore-notes` → Settings →
Environment variables → 编辑 `ADMIN_PASSWORD`（Production 和 Preview 都要改）→ 重新部署。

## 重新部署

推送到 GitHub `main` 分支即自动部署：

```bash
git add . && git commit -m "更新文章或代码" && git push origin main
```

本地没有直接可用的 git 凭证时，也可以通过 GitHub REST API 更新文件内容触发部署。

## 本地预览

动态功能依赖 Cloudflare 的 D1 与 Pages Functions，本地无法完整运行。纯静态页面可临时预览：

```bash
python -m http.server 8000
```

## 安全说明

- 会话使用 HMAC-SHA256 签名，密钥仅在服务端环境变量中。
- Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax`。
- 管理接口全部校验会话，未授权返回 401。
- 建议为 `/admin` 额外配置 Cloudflare Access 作为第二层保护。
- 部署期间使用过的 GitHub Personal Access Token 与 Cloudflare API Token 应及时撤销轮换。
