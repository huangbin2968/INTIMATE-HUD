/**
 * 📋动态状态栏 —— SillyTavern 扩展入口。
 *
 * 数据流：
 *   聊天里最新的状态块  ─┐
 *   或 MVU / 酒馆助手变量 ─┴→ 条目 → 状态模型 → 悬浮 HUD
 */
import { entriesToState, entriesFromData, extractTitle } from './src/model.js';
import { parseStatus } from './src/protocol.js';
import { parsedToCharacterStates, mergeCharacterStates } from './src/character-model.js';
import { renderInlineStatuses, clearInlineStatuses } from './src/inline.js';
import {
  readVariablesFor,
  lastAssistantIndex,
} from './src/adapter.js';
import { StateStore } from './src/store.js';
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

async function rebuildInlineStatuses() {
  const context = contextOf();
  if (!context) return;
  const chat = Array.isArray(context.chat) ? context.chat : [];
  const snapshots = [];
  let accumulated = [];

  for (let index = 0; index < chat.length; index += 1) {
    const message = chat[index];
    if (!message || message.is_user) continue;

    let incoming = [];
    const parsed = parseStatus(message.mes ?? '');
    if (parsed) {
      incoming = parsedToCharacterStates(parsed, {
        source: parsed.source === 'block' ? 'block' : 'tail',
        messageIndex: index,
        at: Date.now(),
      });
    } else if (index === lastAssistantIndex(chat)) {
      // 兼容 MVU / 酒馆助手：变量通道仅作为当前最新楼层的回退来源。
      const variables = await readVariablesFor(index);
      if (variables) {
        const entries = entriesFromData(variables);
        const state = entriesToState(entries, {
          title: extractTitle(entries),
          source: 'vars',
          messageIndex: index,
          at: Date.now(),
        });
        if (state.title || state.rows.length || state.stats.length || state.chips.length || state.tip) {
          incoming = [state];
        }
      }
    }

    if (!incoming.length) continue;
    accumulated = mergeCharacterStates(accumulated, incoming);
    snapshots.push({
      messageIndex: index,
      characters: accumulated.map((state) => ({
        ...state,
        chips: state.chips.map((item) => ({ ...item })),
        stats: state.stats.map((item) => ({ ...item })),
        rows: state.rows.map((item) => ({ ...item })),
        tip: state.tip ? { ...state.tip } : null,
      })),
    });
  }

  renderInlineStatuses(snapshots);
}

async function refresh() {
  await rebuildInlineStatuses();
}

function mount() {
  if (!settings?.enabled) {
    unmount();
    return;
  }
  if (!store) store = new StateStore(contextOf);
  refresh().catch((error) => console.warn('[动态状态栏] 首次刷新失败', error));
}

function unmount() {
  clearInlineStatuses();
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
    hud: () => null,
    refreshInline: () => refresh(),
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
