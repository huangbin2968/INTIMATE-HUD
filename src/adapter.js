/**
 * 宿主适配：从聊天数组里找最新的状态块，并探测 MVU / 酒馆助手变量。
 * 只依赖传入的对象，方便单测时注入假数据。
 */
import { parseStatus } from './protocol.js';
import { entriesFromData, extractTitle } from './model.js';

/** 从后往前找最近一条带状态块的 AI 消息 */
export function findLatestStatus(chat, options = {}) {
  const maxScan = Number(options.maxScan) || 60;
  if (!Array.isArray(chat) || chat.length === 0) return null;

  const start = chat.length - 1;
  const stop = Math.max(0, start - maxScan);
  for (let index = start; index >= stop; index -= 1) {
    const message = chat[index];
    if (!message || message.is_user) continue;
    const parsed = parseStatus(message.mes ?? '');
    if (parsed) return { parsed, index, message };
  }
  return null;
}

/** 统一成 { title, entries } */
export function toEntries(parsed) {
  if (!parsed) return null;
  if (parsed.kind === 'lines') {
    return { title: parsed.title || '', entries: parsed.entries };
  }
  const entries = entriesFromData(parsed.data);
  return { title: extractTitle(entries), entries };
}

/** 统一成角色列表；旧版单角色协议自动包装成长度为 1 的数组。 */
export function toCharacterEntries(parsed) {
  if (!parsed) return [];
  if (parsed.kind === 'characters') {
    return parsed.characters.map((character) => ({
      title: character.title || '',
      entries: Array.isArray(character.entries) ? character.entries : [],
    }));
  }
  const single = toEntries(parsed);
  return single ? [single] : [];
}

/** 最近一条 AI 消息的下标 */
export function lastAssistantIndex(chat) {
  if (!Array.isArray(chat)) return -1;
  for (let index = chat.length - 1; index >= 0; index -= 1) {
    if (chat[index] && !chat[index].is_user) return index;
  }
  return -1;
}

/** 探测可用的变量接口 */
export function detectVariableSource(win = globalThis) {
  try {
    const helper = win?.TavernHelper;
    if (helper && typeof helper.getVariables === 'function') return { kind: 'tavern-helper', api: helper };
    if (typeof win?.getVariables === 'function') return { kind: 'tavern-helper', api: win };
    const mvu = win?.Mvu;
    if (mvu && typeof mvu.getMvuData === 'function') return { kind: 'mvu', api: mvu };
  } catch {
    /* 宿主可能禁止访问，忽略 */
  }
  return null;
}

/** 读取指定楼层的变量（同步或异步接口都兼容） */
export async function readVariablesFor(index, win = globalThis) {
  const source = detectVariableSource(win);
  if (!source) return null;
  try {
    const request = { type: 'message', message_id: index };
    const data = source.kind === 'mvu'
      ? await source.api.getMvuData(request)
      : await source.api.getVariables(request);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}
