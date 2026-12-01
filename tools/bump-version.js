#!/usr/bin/env node
/**
 * 静态资源版本号一键维护工具
 *
 * 背景：Cloudflare Pages 默认给 /assets/* 加上 `Cache-Control: public, max-age=14400`，
 * 部署新代码后浏览器 / 微信内置浏览器仍会使用 4 小时前的旧 JS，导致「明明改了却不生效」。
 * 本脚本给所有 HTML 里引用的 CSS / JS 追加 `?v=<版本号>`，让 URL 变化从而绕过缓存。
 *
 * 用法：
 *   node tools/bump-version.js            # 使用当天日期作为版本号（YYYYMMDD）
 *   node tools/bump-version.js 20261201-2 # 指定版本号
 *   node tools/bump-version.js --check    # 只检查当前 HTML 是否带版本号，不修改
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const HTML_FILES = [
  'index.html',
  'post.html',
  'archive.html',
  'tags.html',
  'search.html',
  'about.html',
  '404.html',
  'admin.html',
];

/** 需要打版本戳的资源路径前缀 */
const ASSET_RE = /((?:src|href)=")(\/assets\/[^"?]+)(\?v=[^"]*)?(")/g;

function currentStamp() {
  // 取任意一个 HTML 里已有的版本号，找不到则回退到当天日期
  for (const f of HTML_FILES) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const m = fs.readFileSync(p, 'utf8').match(/\/assets\/[^"?]+\?v=([^"&]+)/);
    if (m) return m[1];
  }
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

function stampAll(stamp, checkOnly) {
  let totalChanged = 0;
  let missing = [];

  for (const f of HTML_FILES) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) {
      missing.push(f + '（文件不存在）');
      continue;
    }
    const src = fs.readFileSync(p, 'utf8');
    let hits = 0;
    const out = src.replace(ASSET_RE, (full, pre, asset, old, post) => {
      hits++;
      if (old === `?v=${stamp}`) return full;
      return `${pre}${asset}?v=${stamp}${post}`;
    });

    if (hits === 0) {
      missing.push(f + '（未找到 /assets 引用）');
      continue;
    }
    if (out !== src) {
      totalChanged++;
      if (!checkOnly) fs.writeFileSync(p, out, 'utf8');
      console.log(`  ${checkOnly ? '待更新' : '已更新'} ${f}  （${hits} 处引用）`);
    } else {
      console.log(`  已是最新 ${f}  （${hits} 处引用）`);
    }
  }

  if (missing.length) {
    console.log('\n提示：');
    missing.forEach((m) => console.log('  - ' + m));
  }
  console.log(`\n版本号：${stamp}${checkOnly ? '（检查模式，未写入）' : ''}`);
  console.log(`变更文件数：${totalChanged}`);
}

const arg = process.argv[2];
if (arg === '--check') {
  const stamp = process.argv[3] || currentStamp();
  console.log(`检查模式：期望版本号 ${stamp}\n`);
  stampAll(stamp, true);
} else {
  const stamp = arg || currentStamp();
  if (!/^[A-Za-z0-9._-]+$/.test(stamp)) {
    console.error('版本号只能包含字母、数字、点、下划线和连字符');
    process.exit(1);
  }
  console.log(`设置资源版本号为 ${stamp}\n`);
  stampAll(stamp, false);
}
{"path":"fce7f189232ac6349814f8910c52d3aa047e79f8","mode":"100644","type":"blob"}
