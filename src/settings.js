/**
 * 设置面板：挂到酒馆的扩展设置区，读写 extensionSettings。
 */

/**
 * 从自身 URL 反推扩展文件夹名（仓库叫 INTIMATE-HUD 也能找到模板）。
 * 形如 /scripts/extensions/third-party/<folder>/src/settings.js
 */
function extensionFolderName() {
  try {
    const path = new URL(import.meta.url).pathname;
    const match = path.match(/\/extensions\/third-party\/([^/]+)\//);
    if (match) return `third-party/${decodeURIComponent(match[1])}`;
  } catch {
    /* 忽略，走默认 */
  }
  return 'third-party/dynamic-status-bar';
}

export async function mountSettings(options) {
  const {
    getContext,
    getSettings,
    save,
    onChange,
    onRefresh,
    onClear,
    onResetPosition,
  } = options;

  let html = '';
  try {
    const context = getContext();
    if (typeof context.renderExtensionTemplateAsync === 'function') {
      html = await context.renderExtensionTemplateAsync(extensionFolderName(), 'settings');
    }
  } catch {
    /* 落到下面的 fetch */
  }

  if (!html) {
    try {
      const response = await fetch(new URL('./settings.html', import.meta.url));
      html = await response.text();
    } catch {
      return false;
    }
  }

  const holder = document.getElementById('extensions_settings2') ?? document.getElementById('extensions_settings');
  if (!holder) return false;
  holder.insertAdjacentHTML('beforeend', html);

  const settings = getSettings();
  const $ = (id) => document.getElementById(id);

  const enabled = $('dsb_enabled');
  const animation = $('dsb_animation');
  const showTip = $('dsb_show_tip');
  const theme = $('dsb_theme');

  if (enabled) enabled.checked = settings.enabled !== false;
  if (animation) animation.checked = settings.animation !== false;
  if (showTip) showTip.checked = settings.showTip !== false;
  if (theme) theme.value = settings.theme || 'auto';

  const commit = (patch) => {
    Object.assign(getSettings(), patch);
    save();
    onChange?.();
  };

  enabled?.addEventListener('change', () => commit({ enabled: enabled.checked }));
  animation?.addEventListener('change', () => commit({ animation: animation.checked }));
  showTip?.addEventListener('change', () => commit({ showTip: showTip.checked }));
  theme?.addEventListener('change', () => commit({ theme: theme.value }));

  $('dsb_refresh')?.addEventListener('click', () => onRefresh?.());
  $('dsb_clear')?.addEventListener('click', () => onClear?.());
  $('dsb_reset')?.addEventListener('click', () => onResetPosition?.());

  return true;
}
