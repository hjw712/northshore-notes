# 北岸随笔

一个零构建的纯静态博客，可直接由 Cloudflare Pages 托管。

## 目录结构

```
index.html          首页
archive.html        归档页
tags.html           标签页
about.html          关于页
posts/              文章页
assets/css/         样式
```

## 本地预览

在项目根目录运行：

```bash
python -m http.server 8000
```

浏览器访问 `http://localhost:8000`。

## 添加文章

1. 复制 `posts/` 下任一 HTML 文件，重命名文件名。
2. 修改 `<title>`、`<meta name="description">`、文章标题、日期、标签和正文。
3. 在 `index.html`、`archive.html`、`tags.html` 中添加对应链接。

## 部署到 Cloudflare Pages

1. 将本仓库推送到 GitHub。
2. 登录 Cloudflare 控制台，进入 **Workers & Pages**。
3. 选择 **Create application → Pages → Connect to Git**。
4. 授权 GitHub 并选择本仓库。
5. 构建配置：
   - Framework preset: **None**
   - Build command: **留空**
   - Build output directory: **/**（仓库根目录）
6. 点击 **Save and Deploy**。部署完成后获得 `项目名.pages.dev` 域名。
7. 在 **Settings → Custom domains** 中绑定自己的域名。

> 注意：Direct Upload 创建的项目不能切换为 Git 集成。若计划长期自动部署，请始终使用 Git 集成方式创建项目。

## 设计说明

- 纯 HTML/CSS，无 JavaScript 依赖，无构建步骤。
- 响应式布局，移动端自动切换为单栏。
- 样式集中在 `assets/css/style.css`，修改配色只需调整 `:root` 中的变量。
