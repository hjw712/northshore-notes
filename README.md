# 北岸随笔

基于 Cloudflare Pages + D1 + R2 的动态博客，含 Admin 后台、在线文章编辑、浏览量统计、
图片与视频上传媒体库，以及全站页面内容与外观的可视化配置。

前台于 2026-12-01 完成整体重做：换成 **Swiss Modernism 2.0** 设计系统（严格 12 栏栅格、
中性灰阶 + 单一蓝色强调、系统字体栈、非对称留白），并补齐了全文搜索、目录、相关推荐、
RSS、站点地图、置顶、阅读进度、代码高亮与复制等博客应有的能力。

**线上地址**：https://jianwen.qzz.io （备用域名 https://northshore-notes.pages.dev）
**管理后台**：https://jianwen.qzz.io/admin

## 架构

- **前端**：静态 HTML + 原生 JS（无框架、无构建），运行时从 `/api` 读取文章与站点设置。
- **后端**：Cloudflare Pages Functions（`functions/api/[[path]].ts`），单文件 catch-all 路由，运行在边缘。
- **存储**：Cloudflare D1（SQLite）存文章 / 设置 / 媒体元数据；Cloudflare R2 存图片二进制。
- **鉴权**：单一管理员密码，登录后签发 HMAC-SHA256 签名的 HttpOnly Cookie（有效期 7 天）。
- **部署**：GitHub `main` 分支 → Cloudflare Pages Git 集成自动构建部署。
- **页面骨架**：`assets/js/layout.js` 统一注入顶栏 / 移动抽屉 / 页脚，各页面只写 `<main>` 内容。

## 目录结构

```
index.html                  首页（Hero + 精选区 + 最新文章 + 分类 + 侧栏）
post.html                   文章页（?slug=xxx，三栏：目录 | 正文 | 分享，含上下篇与相关推荐）
archive.html                归档页（年 → 月 两级时间线）
tags.html                   标签页（标签云 + 点击筛选，支持 #标签 深链接）
search.html                 搜索页（全文检索，关键词高亮，防抖 250ms）
about.html                  关于页（正文由后台配置，Markdown）
404.html                    404 页（返回首页 / 搜索 / 归档三个出口）
admin.html                  管理后台（文章 / 媒体库 / 站点设置）
functions/api/[[path]].ts   API 路由（唯一后端入口）
_headers                    Pages 响应头（缓存策略 + 安全头）
_redirects                  Pages 路由规则（旧静态文章路径 301 到规范地址）
schema.sql                  D1 建表语句（含 cover_image / word_count / pinned / media / kind / duration）
wrangler.toml               Pages 配置、D1 绑定、R2 绑定
assets/css/style.css        前台样式（Swiss Modernism 设计系统 + 12 色标签胶囊）
assets/css/admin.css        后台样式（媒体库网格 / 图片选择器）
assets/js/api.js            fetch 封装（含 multipart 上传）
assets/js/md.js             Markdown 渲染器（语法高亮 / 表格 / 代码块 / TOC / 图片 / 视频 / 嵌入）
assets/js/theme.js          主题核心（三态切换 / 优先级裁决 / 跟随系统）
assets/js/layout.js         页面骨架注入（顶栏 / 移动抽屉 / 页脚 / 社交链接）
assets/js/site.js           前台渲染（文章行 / 首页分区 / 统计聚合 / 显示开关）
assets/js/settings.js       设置加载与外观应用（CSS 变量 / Logo / favicon / 首屏图）
assets/js/ui.js             交互层（抽屉焦点锁 / 返回顶部 / 代码复制 / 阅读进度 / 分享 / 快捷键）
assets/js/toc.js            文章目录渲染与滚动高亮（IntersectionObserver）
assets/js/admin.js          后台逻辑（登录 / 编辑器 / 媒体库 / 设置面板）
assets/img/                 图片源文件（封面与示意图，运行时由 R2 提供）
tools/make-cover.py         封面图生成脚本（纯 Python，无第三方依赖）
tools/bump-version.js       静态资源版本号一键维护（改 JS/CSS 后必跑）
```

## API 接口

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| GET | `/api/posts` | 已发布文章列表（置顶优先） | 否 |
| GET | `/api/posts/:slug` | 文章详情（浏览量 +1） | 否 |
| GET | `/api/posts/related/:slug` | 相关推荐（共同标签 ×2 + 同分类 ×1 打分） | 否 |
| GET | `/api/search?q=` | 全文搜索（标题 / 摘要 / 正文 / 分类 / 标签） | 否 |
| GET | `/api/rss.xml` | RSS 2.0 订阅源 | 否 |
| GET | `/api/sitemap.xml` | sitemap.xml 站点地图 | 否 |
| GET | `/api/settings` | 全站站点设置 + 分组元数据 | 否 |
| GET | `/api/img/:key` | 从 R2 读取图片 | 否 |
| GET | `/api/video/:key` | 从 R2 读取视频（支持 HTTP Range 分片） | 否 |
| POST | `/api/auth/login` | 登录 | 否 |
| POST | `/api/auth/logout` | 退出 | 否 |
| GET | `/api/admin/check` | 会话检查 | 是 |
| GET | `/api/admin/posts` | 全部文章（含草稿） | 是 |
| POST | `/api/admin/posts` | 新建文章 | 是 |
| PUT | `/api/admin/posts/:id` | 更新文章 | 是 |
| DELETE | `/api/admin/posts/:id` | 删除文章 | 是 |
| GET | `/api/admin/settings` | 读取设置（含 overrides / defaults） | 是 |
| PUT | `/api/admin/settings` | 保存设置（仅写入变更项） | 是 |
| GET | `/api/admin/media` | 媒体库列表 | 是 |
| POST | `/api/admin/upload` | 上传图片 / 视频到 R2 | 是 |
| DELETE | `/api/admin/media/:id` | 删除媒体（R2 对象 + D1 记录） | 是 |

## 当前部署配置

| 项目 | 值 |
|------|-----|
| Cloudflare 账户 ID | `f90180869271bafbe510a88d85932bcf` |
| Pages 项目 | `northshore-notes` |
| GitHub 仓库 | `hjw712/northshore-notes`（main 分支，Git 集成自动部署） |
| D1 数据库 | `northshore-db` |
| D1 Database ID | `7fa44ee3-9b98-4d0f-ae65-724c03776e7f` |
| D1 绑定名 | `DB` |
| R2 存储桶 | `rinblog` |
| R2 绑定名 | `IMAGES` |
| 构建命令 | 留空 |
| 输出目录 | `/`（仓库根目录） |
| Framework preset | None |

> `ADMIN_PASSWORD` 与 `SESSION_SECRET` 以 Secret 形式配置在 Pages 项目的
> Settings → Environment variables 中（Production 与 Preview 均已设置），
> 未写入仓库。需要修改密码时在该处更新并重新部署。

## 本地开发

### 依赖

- Node.js 18+（仅用于 `wrangler` CLI）
- Cloudflare 账号（Pages / D1 / R2）

```bash
npm install -g wrangler        # 或 npx wrangler@latest，无需全局安装
wrangler login                 # 登录 Cloudflare 账号
```

### 初始化数据库

```bash
# 建表（posts / settings / media）
wrangler d1 execute northshore-db --file=schema.sql --remote

# 已部署实例如需补列，用以下语句（幂等性由实际列是否存在决定）
wrangler d1 execute northshore-db --remote \
  --command="ALTER TABLE posts ADD COLUMN cover_image TEXT NOT NULL DEFAULT ''"
wrangler d1 execute northshore-db --remote \
  --command="ALTER TABLE posts ADD COLUMN word_count INTEGER NOT NULL DEFAULT 0"

# 视频支持需要给 media 表补两列
wrangler d1 execute northshore-db --remote \
  --command="ALTER TABLE media ADD COLUMN kind TEXT NOT NULL DEFAULT 'image'"
wrangler d1 execute northshore-db --remote \
  --command="ALTER TABLE media ADD COLUMN duration INTEGER NOT NULL DEFAULT 0"

# 置顶文章（2026-12 重做新增）
wrangler d1 execute northshore-db --remote \
  --command="ALTER TABLE posts ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0"
```

> `wrangler.toml` 中的 `[[d1_databases]]` 与 `[[r2_buckets]]` 会被 Cloudflare Pages
> 构建时读取并自动注入绑定，**无需**在控制台手动添加。

### 本地运行

```bash
# 完整运行（Pages Functions + D1 + R2 本地模拟）
wrangler pages dev . --port 8788 --d1 DB=northshore-db --r2 IMAGES

# 需要绑定真实远端数据时加 --remote
wrangler pages dev . --port 8788 --remote
```

本地预览地址：`http://localhost:8788`、后台 `http://localhost:8788/admin`。

纯静态页面（无 API 数据）可用任意静态服务器：

```bash
python -m http.server 8000
```

### 环境变量

本地开发用 `.dev.vars`（不要提交到仓库）：

```ini
ADMIN_PASSWORD=你的管理密码
SESSION_SECRET=任意长随机字符串
```

`SESSION_SECRET` 用于签名会话 Cookie，一旦设定并有用户登录后不宜更换，否则需重新登录。

### 生成封面图

封面图用纯 Python 脚本生成，无需安装任何依赖：

```bash
python tools/make-cover.py                # 输出 assets/img/cover.png
python tools/make-cover.py out/hero.png   # 指定输出路径
```

生成后在后台「媒体库」上传，设为文章封面即可。

## 日常使用

### 写文章

1. 打开 https://northshore-notes.pages.dev/admin 并输入管理员密码。
2. 点击「新建文章」，填写 slug（小写字母、数字、连字符）、标题、摘要、分类、标签、阅读时长。
3. 可选：从「媒体库」选一张图作为封面。
4. 正文支持 Markdown：`##` 标题、`**加粗**`、`` `代码` ``、`-` 列表、`> 引用`、`---` 分隔线、
   `![说明](图片地址)` 图片、`[链接](地址)` 外链（自动新窗口打开）、
   `!video[说明](视频地址)` 视频、`!embed[说明](第三方视频页地址)` 视频嵌入。
5. 选择「发布」或保存为草稿，点击保存。
6. 文章页地址为 `https://northshore-notes.pages.dev/post.html?slug=<你的slug>`。

字数由服务端按「中文按字、西文按词」统计，展示为「N 分钟读完 (大约 M 个字)」。

### 上传图片与视频

后台「媒体库」支持拖拽或点击上传，图片与视频共用一套上传入口：

| 类型 | 允许格式 | 大小上限 | 存放路径 |
|------|----------|----------|----------|
| 图片 | JPG / PNG / GIF / WebP / AVIF / SVG | 8 MB | `uploads/YYYY/MM/<随机ID>.<ext>` |
| 视频 | MP4 / WebM / MOV / M4V / OGV / AVI | 100 MB | `videos/YYYY/MM/<随机ID>.<ext>` |

- 图片通过 `/api/img/<key>` 提供，带 `immutable` 缓存头；SVG 额外下发 CSP 阻断脚本执行。
- 视频通过 `/api/video/<key>` 提供，**支持 HTTP Range**（返回 206 与 `Content-Range`），
  浏览器因此可以拖动进度条、按需拉取分片，而不必一次性下载整个文件。
- 上传时会校验文件头魔数：浏览器上报的 `Content-Type` 可以伪造，
  魔数比对能挡住「HTML 伪装成图片」「文本伪装成视频」这类提交。
- 媒体库提供「全部 / 图片 / 视频」筛选，视频项显示首帧缩略图与时长。
- 媒体库中的文件可直接「插入正文」：图片生成 `![alt](url)`，视频生成 `!video[alt](url)`。
- 图片还能设为文章封面（封面选择器只列出图片）。

### 在文章里插入视频

正文支持 Markdown，视频有三种写法：

```markdown
!video[说明文字](/api/video/videos/2026/12/xxxx.mp4)
```

显式声明视频，推荐使用。

```markdown
![说明文字](/api/video/videos/2026/12/xxxx.mp4)
```

地址以视频扩展名结尾（`.mp4` / `.webm` / `.mov` / `.m4v` / `.ogv` / `.ogg` / `.avi` / `.mkv` / `.flv`）时，
自动按视频渲染，不必写 `!video`。

```markdown
!embed[说明文字](https://www.bilibili.com/video/BV1xx411c7mD)
```

嵌入第三方视频站。支持哔哩哔哩（含 `b23.tv` 短链）、YouTube（`youtube.com` / `youtu.be`）、
Vimeo，地址会被转换成对应的播放器 iframe；未在白名单内的站点不会渲染 iframe。

也可以直接在后台编辑器点「插入视频」按钮，从媒体库里挑选并插入。

播放器统一 16:9 比例、撑满版心宽度，带原生播放控件（进度条、音量、全屏、倍速），
移动端支持 `playsinline` 内联播放；说明文字显示在播放器下方的 `figcaption`。

### 修改页面内容与外观

站点所有页面的文案都可在后台「站点设置」修改，无需改代码：

1. 打开后台 → 「站点设置」。
2. 按分组编辑：全站品牌、导航菜单、页脚、首页首屏、首页侧栏、归档页、标签页、关于页、
   文章页、外观主题、图片资源、显示选项。
3. 关于页正文支持 Markdown；字段留空表示使用系统默认值。
4. 面板顶部显示「待保存变更数」，只提交真正改动的字段，避免把默认值写死进数据库。
5. 点击「保存设置」，刷新前台页面即可看到效果。

可配置项共 **33** 个，存储在 D1 的 `settings` 表（键值结构），仅保存被覆盖过的条目，
其余在服务端由默认值补齐。

外观相关设置：

| 键 | 说明 |
|----|------|
| `accent_color` | 主色调，任意十六进制颜色，自动推导配套的浅色/深色变体 |
| `theme_mode` | `light` / `dark` / `auto`（跟随系统），作为访客的**默认**主题 |
| `logo_image` | 左上角站点 Logo 图片 |
| `favicon_image` | 浏览器标签页图标 |
| `hero_image` | 首页首屏背景图（浅色下以 14% 透明度叠加） |
| `show_view_count` | 文章列表是否显示浏览量 |
| `show_read_time` | 文章列表是否显示阅读时长 |

### 主题切换

右上角的主题按钮按 **浅色 → 深色 → 跟随系统** 循环，点击立即生效并记住选择。

主题裁决由 `assets/js/theme.js` 统一负责，优先级固定为：

```
用户显式选择（localStorage） > 站点默认主题（localStorage 缓存） > 系统偏好
```

- **用户显式选择**：访客点过按钮后写入 `nb-theme-user`，刷新与跨页都保持。
- **站点默认主题**：`/api/settings` 的 `theme_mode` 写入 `nb-theme-default`，仅在访客未做过选择时生效。
- **系统偏好**：`theme_mode` 为 `auto` 时跟随 `prefers-color-scheme`，并在系统主题变化时实时响应。

站点主题被管理员改动时，服务端会更新 `theme_stamp` 版本戳；前端发现戳变化即清除访客的旧选择，
保证新的站点默认主题对所有访客立即生效。后台「外观主题」分组可查看本机当前状态并手动清除。

实现要点：

- 每个页面的 `<head>` 内有一段同步内联脚本，在 CSS 生效前就写入 `data-theme`，避免深色模式下的白屏闪烁。
- 标签胶囊配色由 CSS 的 `[data-tag="n"]` 选择器驱动，切换主题时自动换色，无需重绘 DOM。
- `data-theme` 表示实际生效的明暗，`data-theme-mode` 表示当前模式（`light`/`dark`/`auto`），后者驱动按钮图标。

### 浏览量

每次公开访问文章详情接口 `/api/posts/:slug`，D1 中对应文章的 `views` 字段 +1。
后台文章列表可查看每篇的浏览量。

### 旧链接跳转

站点早期使用 `/posts/<slug>` 作为静态文章路径，迁移到 D1 后统一为 `/post.html?slug=<slug>`。
`_redirects` 文件中保留了 301 规则，旧链接会自动跳转到规范地址，避免重复内容影响收录。

### 修改密码

Cloudflare 控制台 → Workers & Pages → `northshore-notes` → Settings →
Environment variables → 编辑 `ADMIN_PASSWORD`（Production 和 Preview 都要改）→ 重新部署。

## 重新部署

推送到 GitHub `main` 分支即自动部署：

```bash
git add . && git commit -m "更新文章或代码" && git push origin main
```

本地没有直接可用的 git 凭证时，也可以通过 GitHub REST API 的 Contents API 更新文件内容触发部署。

### 静态资源缓存（重要）

Cloudflare Pages 默认给 `/assets/*` 加 `Cache-Control: public, max-age=14400`（缓存 4 小时）。
这会导致**部署了新代码，浏览器 / 微信内置浏览器却仍在执行旧的 JS**，表现为「明明改了却不生效」
（例如文章里的 `!video[...]` 被当成普通链接渲染）。

本项目用两层机制根治：

1. **`_headers`** —— 覆盖 Pages 默认缓存策略：
   - `/assets/js/*`、`/assets/css/*` → `max-age=0, must-revalidate`，每次回源校验（靠 ETag 返回 304，流量极小）
   - `/assets/img/*` → `max-age=31536000, immutable`，内容不变可长期缓存
   - 同时下发 `X-Content-Type-Options`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy`
2. **版本戳** —— 所有 HTML 引用 `/assets/...` 时带 `?v=<版本号>`，URL 变化即刻绕过所有缓存层

**改了 JS / CSS 后必须执行：**

```bash
node tools/bump-version.js        # 用当天日期作为版本号
node tools/bump-version.js 20260101-2   # 或手动指定
node tools/bump-version.js --check       # 只检查，不修改
```

改完记得 `git add . && git commit -m "..." && git push origin main`。

## 前台功能清单（2026-12-01 重做版）

**设计系统**：Swiss Modernism 2.0 —— 严格 12 栏栅格、中性灰阶 + 单一蓝色强调色
（`--accent: #2563eb`，深色模式 `#60a5fa`）、系统字体栈（不依赖 Google Fonts，国内访问更快）、
非对称留白、克制装饰。设计参数：variance 7 / motion 5 / density 4。

**页面与组件**

| 能力 | 位置 |
|------|------|
| 首页 Hero + 统计 + 精选区 + 最新文章 + 分类网格 + 侧栏 | `index.html` |
| 文章页三栏：目录 \| 正文 \| 分享侧栏 | `post.html` |
| 自动目录 + 滚动联动高亮（IntersectionObserver） | `assets/js/toc.js` |
| 阅读进度条 / 返回顶部 / 滚动显现动效 | `assets/js/ui.js` |
| 移动端抽屉（焦点锁、Esc 关闭、滚动锁定、视口变宽自动关） | `assets/js/layout.js` + `ui.js` |
| 上/下篇文章导航、相关推荐 | `post.html` + `/api/posts/related/:slug` |
| 全文搜索（250ms 防抖、关键词高亮、`?q=` 深链接、`/` 快捷键聚焦） | `search.html` + `/api/search` |
| RSS 订阅 / sitemap.xml | `/api/rss.xml`、`/api/sitemap.xml` |
| 置顶文章（后台可勾选，首页进精选区） | `posts.pinned` |
| 归档时间线（年 → 月两级） | `archive.html` |
| 标签云 + 点击筛选 + `#标签` 深链接 | `tags.html` |
| 404 页 | `404.html` |
| 三态主题（浅色 / 深色 / 跟随系统）+ 站点默认主题 | `assets/js/theme.js` |

**Markdown 渲染能力**（`assets/js/md.js`，零依赖零构建）

- 语法高亮：js / ts / py / sh（含别名归一化），语言标注 + 一键复制
- 表格渲染（对齐方式识别）、标题锚点（中文保留）、目录数据输出
- 视频三种写法：`!video[说明](地址)` / `![说明](xxx.mp4)` 自动识别 / `!embed[说明](B站·YouTube·Vimeo)`
- HTML 转义、`javascript:` / `data:` 协议拦截

**可配置项**（后台「站点设置」）

- 首页分区：精选区标题、最新文章标题、分类标题、订阅区标题与文案
- 文章页：目录标题、相关文章标题、分享标题、返回文案
- 显示开关：浏览量、阅读时长、目录、相关推荐、分享、代码复制、作者
- 导航项：首页 / 归档 / 标签 / 搜索 / 关于
- 社交链接：GitHub、邮件、微博、X（未配置的图标自动隐藏）

## 设计参考

前台版式参考 [shakyshark.blogspot.com](https://shakyshark.blogspot.com/)、
[kn007.net](https://kn007.net/)、[cnkirito.moe](https://www.cnkirito.moe/) 的共同做法：

- 单栏内容流 + 细横线分隔，条目之间靠留白分层
- 元信息行：`日期 · 分类 · 阅读时长 · 浏览量`，配 14px 线性图标
- 多色标签胶囊（12 组低饱和配色，按标签名散列稳定取色）
- 条目右下角「阅读全文 →」入口

重做版在此基础上引入 12 栏栅格与三栏文章页，配色从 GitHub Primer 换成中性灰阶 + 单一强调色，
正文排版改用系统字体栈（`-apple-system` / `PingFang SC` / `Microsoft YaHei`）。

## 安全说明

- 会话使用 HMAC-SHA256 签名，密钥仅在服务端环境变量中。
- Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax`。
- 管理接口全部校验会话，未授权返回 401。
- 上传接口校验 MIME 白名单、文件头魔数与大小上限（图片 8 MB / 视频 100 MB）；
  R2 对象键经过安全字符校验，阻断路径穿越。
- SVG 响应附加 `Content-Security-Policy: default-src 'none'; sandbox`，阻断脚本执行。
- Markdown 渲染前统一过滤 URL，只放行站内相对路径与 `http(s)`，
  阻断 `javascript:` / `data:` 等可执行协议。
- 第三方视频嵌入走白名单站点，只生成播放器 iframe，不透传原始地址。
- 建议为 `/admin` 额外配置 Cloudflare Access 作为第二层保护。
- 部署期间使用过的 GitHub Personal Access Token 与 Cloudflare API Token 应及时撤销轮换。
