/**
 * 📋动态状态栏 —— SillyTavern 扩展入口。
 *
 * 数据流：
 *   聊天里最新的状态块  ─┐
 *   或 MVU / 酒馆助手变量 ─┴→ 条目 → 状态模型 → 悬浮 HUD
 */
import {
  entriesToState,
  entriesFromData,
  extractTitle,
  mergeState,
  diffState,
  hasContent,
  emptyState,
} from './src/model.js';
import {
  findLatestStatus,
  toEntries,
  readVariablesFor,
  lastAssistantIndex,
} from './src/adapter.js';
import { StateStore } from './src/store.js';
import { createHud } from './src/hud.js';
import { mountSettings } from './src/settings.js';

const MODULE = 'dynamic-status-bar';
const DEFAULTS = Object.freeze({
  enabled: true,
  animation: true,
  showTip: true,
  theme: 'auto',
});

let hud = null;
let settings = null;
let store = null;
let refreshTimer = null;
let settingsMounted = false;
const bindings = [];

const contextOf = () => globalThis.SillyTavern?.getContext?.() ?? null;

function getSettings() {
  const context = contextOf();
  if (!context) return { ...DEFAULTS };
  if (!context.extensionSettings) context.extensionSettings = {};
  const current = context.extensionSettings[MODULE];
  if (!current || typeof current !== 'object') {
    context.extensionSettings[MODULE] = { ...DEFAULTS };
  } else {
    for (const key of Object.keys(DEFAULTS)) {
      if (!(key in current)) current[key] = DEFAULTS[key];
    }
  }
  return context.extensionSettings[MODULE];
}

function saveSettings() {
  try {
    contextOf()?.saveSettingsDebounced?.();
  } catch {
    /* 忽略 */
  }
}

function scheduleRefresh(delay = 60) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh().catch((error) => console.warn('[动态状态栏] 刷新失败', error));
  }, delay);
}

async function readStatusData() {
  const context = contextOf();
  if (!context) return null;
  const chat = Array.isArray(context.chat) ? context.chat : [];

  const found = findLatestStatus(chat);
  if (found) {
    const normalized = toEntries(found.parsed);
    if (!normalized) return null;
    return entriesToState(normalized.entries, {
      title: normalized.title,
      source: found.parsed.source === 'block' ? 'block' : 'tail',
      messageIndex: found.index,
      at: Date.now(),
    });
  }

  const index = lastAssistantIndex(chat);
  if (index < 0) return null;
  const variables = await readVariablesFor(index);
  if (!variables) return null;

  const entries = entriesFromData(variables);
  return entriesToState(entries, {
    title: extractTitle(entries),
    source: 'vars',
    messageIndex: index,
    at: Date.now(),
  });
}

async function refresh() {
  if (!hud) return;
  const next = await readStatusData();
  const previous = store?.state ?? null;

  if (next && hasContent(next)) {
    let merged = next;
    const sameChatLater = previous
      && Number.isFinite(previous.meta?.messageIndex)
      && previous.meta.messageIndex >= 0
      && next.meta.messageIndex >= previous.meta.messageIndex;
    if (sameChatLater) merged = mergeState(previous, next);
    store?.save(merged);
    hud.update(merged, diffState(previous, merged));
    return;
  }

  if (previous && hasContent(previous)) {
    hud.update(previous, []);
    return;
  }

  hud.update(emptyState(), []);
}

function mount() {
  if (!settings?.enabled) {
    unmount();
    return;
  }
  if (!hud) {
    hud = createHud({
      animation: settings.animation !== false,
      showTip: settings.showTip !== false,
    });
  }
  if (!hud) return;
  hud.setTheme(settings.theme || 'auto');

  if (!store) store = new StateStore(contextOf);
  store.load();
  refresh().catch((error) => console.warn('[动态状态栏] 首次刷新失败', error));
}

function unmount() {
  hud?.destroy();
  hud = null;
}

function applySettings() {
  unmount();
  mount();
}

async function mountSettingsPanel() {
  if (settingsMounted || !settings) return;
  settingsMounted = await mountSettings({
    getContext: () => contextOf(),
    getSettings,
    save: saveSettings,
    onChange: applySettings,
    onRefresh: () => scheduleRefresh(0),
    onClear: () => {
      store?.clear();
      scheduleRefresh(0);
    },
    onResetPosition: () => {
      try {
        globalThis.localStorage?.removeItem('dsb:pos');
      } catch {
        /* 忽略 */
      }
      applySettings();
    },
  });
}

function bindEvents(eventSource, eventTypes) {
  if (!eventSource?.on) return;
  const add = (name, handler) => {
    if (!name) return;
    eventSource.on(name, handler);
    bindings.push([name, handler]);
  };

  add(eventTypes.APP_READY, () => {
    mount();
    mountSettingsPanel();
  });
  add(eventTypes.CHAT_CHANGED, () => {
    store?.load();
    scheduleRefresh(120);
  });

  for (const name of [
    eventTypes.MESSAGE_RECEIVED,
    eventTypes.CHARACTER_MESSAGE_RENDERED,
    eventTypes.MESSAGE_SWIPED,
    eventTypes.MESSAGE_EDITED,
    eventTypes.MESSAGE_DELETED,
  ]) {
    add(name, () => scheduleRefresh(80));
  }

  add(eventTypes.GENERATION_ENDED, () => scheduleRefresh(200));
}

function unbindEvents() {
  const eventSource = contextOf()?.eventSource;
  if (!eventSource?.removeListener) return;
  for (const [name, handler] of bindings) eventSource.removeListener(name, handler);
  bindings.length = 0;
}

function bootstrap() {
  if (!globalThis.SillyTavern) return;
  settings = getSettings();
  const context = contextOf();
  if (!context) return;

  bindEvents(context.eventSource, context.event_types ?? {});
  mount();
  mountSettingsPanel();

  globalThis.__dsb = {
    refresh: () => scheduleRefresh(0),
    hud: () => hud,
    store: () => store,
    settings: getSettings,
  };
  console.info('[动态状态栏] 已加载');
}

export function onDisable() {
  unbindEvents();
  unmount();
}

export async function onClean() {
  store?.clear();
  try {
    globalThis.localStorage?.removeItem('dsb:pos');
  } catch {
    /* 忽略 */
  }
}

export function onEnable() {
  bootstrap();
}

bootstrap();
