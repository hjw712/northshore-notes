// 北岸随笔 · 主题核心
// ---------------------------------------------------------------------------
// 此前主题切换存在两个叠加缺陷：
//   1. 切换按钮点击后调用 BlogSettings.apply()，而 applyTheme() 会无条件把
//      data-theme 重置为站点设定值，导致「刚切换完就被改回去」，按钮像失灵。
//   2. initLocalTheme() 先读用户偏好，但 BlogSettings.load() 异步返回后又用
//      站点设置覆盖它，用户的主题选择每次刷新都会丢失。
//
// 现在把主题裁决权集中到本模块，优先级固定为：
//   用户显式选择（localStorage）> 站点默认主题（localStorage 缓存）> 系统偏好
//
// 站点默认主题会被缓存到 localStorage，供 <head> 内的首帧内联脚本读取，
// 从而在首次绘制前就确定 data-theme，避免深色模式下的白屏闪烁。
// ---------------------------------------------------------------------------
(function () {
  const KEY_USER = 'nb-theme-user';       // 'light' | 'dark' | 'auto' | null
  const KEY_DEFAULT = 'nb-theme-default'; // 站点设置 theme_mode 的本地缓存
  const KEY_STAMP = 'nb-theme-stamp';     // 站点主题版本戳，用于感知「站点主题变了」

  // 三种模式按此顺序循环
  const MODES = ['light', 'dark', 'auto'];
  const MODE_LABELS = { light: '浅色', dark: '深色', auto: '跟随系统' };

  function readLocal(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function writeLocal(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* 隐私模式下 localStorage 不可用，忽略 */ }
  }

  function normalize(value) {
    return MODES.indexOf(value) >= 0 ? value : null;
  }

  function systemPrefersDark() {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; }
    catch (e) { return false; }
  }

  // 用户显式选择
  function readUserMode() {
    return normalize(readLocal(KEY_USER));
  }

  // 站点默认主题（由 /api/settings 的 theme_mode 写入）
  function readDefaultMode() {
    return normalize(readLocal(KEY_DEFAULT));
  }

  // 裁决出当前模式
  function resolveMode() {
    return readUserMode() || readDefaultMode() || 'auto';
  }

  // 模式 → 实际生效的明暗
  function resolveEffective(mode) {
    const m = normalize(mode) || resolveMode();
    if (m === 'auto') return systemPrefersDark() ? 'dark' : 'light';
    return m;
  }

  function updateButton(mode) {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const label = MODE_LABELS[mode] || mode;
    btn.setAttribute('aria-label', '切换主题（当前：' + label + '）');
    btn.setAttribute('title', '主题：' + label);
  }

  // 把裁决结果写到 DOM
  function apply(mode) {
    const m = normalize(mode) || resolveMode();
    const eff = resolveEffective(m);
    const root = document.documentElement;
    root.setAttribute('data-theme', eff);
    root.setAttribute('data-theme-mode', m);
    // 让滚动条、表单控件等原生 UI 跟随主题
    root.style.colorScheme = eff;
    updateButton(m);
    return eff;
  }

  // 用户主动切换：写入偏好并立即生效
  function setUserMode(mode) {
    const m = normalize(mode);
    if (!m) return null;
    writeLocal(KEY_USER, m);
    apply(m);
    return m;
  }

  // 清除用户显式选择，回到「跟随站点设置」
  function clearUserMode() {
    writeLocal(KEY_USER, null);
    apply(resolveMode());
    return resolveMode();
  }

  // 浅色 → 深色 → 跟随系统 → 浅色
  function cycle() {
    const cur = resolveMode();
    const next = MODES[(MODES.indexOf(cur) + 1) % MODES.length];
    return setUserMode(next);
  }

  // 站点设置变更：只更新「默认主题」缓存，
  // 用户已有的显式选择优先级更高，不会被覆盖。
  function setSiteDefault(mode, stamp) {
    const m = normalize(mode) || 'light';

    // 版本戳变化 = 站点主题被管理员改过。
    // 此时清除访客本机的旧选择，让新的站点默认主题对所有人立即生效。
    const prevStamp = readLocal(KEY_STAMP);
    const nextStamp = stamp || prevStamp || '';
    if (nextStamp && prevStamp && nextStamp !== prevStamp) {
      writeLocal(KEY_USER, null);
    }
    writeLocal(KEY_STAMP, nextStamp || null);

    writeLocal(KEY_DEFAULT, m);
    apply(resolveMode());
    return m;
  }

  function init() {
    apply(resolveMode());

    const btn = document.getElementById('theme-toggle');
    if (btn && btn.getAttribute('data-theme-bound') !== '1') {
      btn.setAttribute('data-theme-bound', '1');
      btn.addEventListener('click', () => { cycle(); });
    }

    // 「跟随系统」模式下，实时响应系统主题变化
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        if (resolveMode() === 'auto') apply('auto');
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (e) { /* 浏览器不支持时忽略 */ }
  }

  window.Theme = {
    init,
    apply,
    cycle,
    setUserMode,
    clearUserMode,
    setSiteDefault,
    resolveMode,
    resolveEffective,
    readUserMode,
    readDefaultMode,
    MODES,
    MODE_LABELS,
  };
})();
