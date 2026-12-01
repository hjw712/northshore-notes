-- 北岸随笔 · D1 数据库结构
-- 在 Cloudflare 控制台 D1 数据库的「控制台」中执行，或用 wrangler d1 execute 执行

CREATE TABLE IF NOT EXISTS posts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  excerpt     TEXT NOT NULL DEFAULT '',
  content     TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT '随笔',
  tags        TEXT NOT NULL DEFAULT '[]',
  read_time   INTEGER NOT NULL DEFAULT 5,
  published   INTEGER NOT NULL DEFAULT 1,
  views       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_posts_published ON posts(published, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_slug ON posts(slug);

-- 站点设置：全站所有页面的可编辑文案
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- 示例数据
INSERT OR IGNORE INTO posts (slug, title, excerpt, content, category, tags, read_time, published, views, created_at, updated_at) VALUES
('cloudflare-pages',
 '把博客迁到边缘：一次 Cloudflare Pages 实践',
 '从 DNS 接入到自动构建，记录一次完整的静态站迁移过程，以及其中几个值得注意的取舍。',
 '## 为什么选择静态化\n\n博客的内容本质是文本，阅读路径也高度可预测：首页列出文章，文章页展示正文，归档和标签页做索引。把渲染提前到构建阶段是自然的选择。静态化之后，服务器上不再有运行时，也就不存在补丁、进程和故障恢复的问题。\n\n> 判断标准可以简化为一句话：如果响应内容对所有读者都相同，就不要在运行时生成它。\n\n## 迁移过程中的三个决定\n\n- **先确定部署方式。** Cloudflare Pages 支持 Git 集成和 Direct Upload，Direct Upload 创建的项目不能切换为 Git 集成。\n- **构建命令留空。** 纯静态 HTML 不需要打包步骤，少一层构建就少一层失败可能。\n- **图片单独存放。** 文章配图放在对象存储中，通过 CDN 分发。\n\n## DNS 接入的注意事项\n\n接入时先把域名解析切到 Cloudflare，再创建 Pages 项目并绑定自定义域名。顺序反过来会导致证书签发时域名验证失败。\n\n另一个容易忽略的点是重定向。从旧地址迁移过来时，务必为原有 URL 保留 301 跳转，否则搜索引擎收录和读者收藏的链接都会失效。',
 '技术', '["Cloudflare","静态站点"]', 8, 1, 0, '2026-11-28T09:00:00Z', '2026-11-28T09:00:00Z'),

('slow-thinking',
 '慢一点，把事情想清楚',
 '当工具足够快，瓶颈就从执行转移到了判断。这是最近半年工作方式的一点总结。',
 '## 快执行的代价\n\n当实现一件事只需要几分钟，人很容易跳过「该不该做」这一步。因为思考需要时间，而执行几乎不需要。结果是产出变多了，但真正值得留下的东西比例下降了。\n\n这不是工具的问题，而是决策环节没有被重新设计。过去由执行成本天然形成的筛选机制消失了，现在需要主动建立一道新的门槛。\n\n## 把判断前置\n\n我现在会在动手前写下三个问题的答案：这件事要解决什么、不做会怎样、做完如何判断成功。如果三个问题都答不上来，通常说明这件事还不需要开始。\n\n这个过程看起来慢，实际上节省的是返工。一个方向错误的项目，执行得越快，偏离得越远。\n\n## 结论\n\n效率提升不会自动带来判断力提升。工具的加速度越大，越需要在前端设置减速带。慢不是为了少做，而是为了确保做完的事情值得做。',
 '随笔', '["思考"]', 5, 1, 0, '2026-11-15T09:00:00Z', '2026-11-15T09:00:00Z'),

('serverless-cost',
 '无服务器架构的成本边界',
 '按量付费并不总是更便宜。用三个真实场景拆解边缘计算的费用结构与适用条件。',
 '## 场景一：低流量内容站点\n\n博客、文档站、作品集这类站点的共同特征是请求量小、内容变化少、读多写少。静态文件托管几乎是最优解：没有运行时费用，带宽成本可预测，维护负担接近零。\n\n判断标准可以简化为一句话：如果响应内容对所有读者都相同，就不要在运行时生成它。\n\n## 场景二：中等规模的 API\n\n当服务需要按用户返回不同内容时，无服务器函数开始发挥作用。此时成本由三部分构成：调用次数、执行时长、出站流量。其中执行时长最容易被低估。\n\n## 场景三：持续高负载\n\n当负载稳定且持续，按量付费的单位成本可能超过预留资源。无服务器架构的优势在于应对波动，而不是承载恒定压力。\n\n## 结论\n\n无服务器不是省钱方案，而是一种把固定成本转换为可变成本的架构选择。判断是否采用的标准，应当是负载形态，而不是技术偏好。',
 '产品', '["架构","成本"]', 11, 1, 0, '2026-10-30T09:00:00Z', '2026-10-30T09:00:00Z');
