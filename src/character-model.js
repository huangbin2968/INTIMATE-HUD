/**
 * 多角色档案模型：把协议层角色分段转换成独立状态，并按角色合并增量更新。
 * 纯函数，不依赖 DOM 或 SillyTavern API。
 */
import {
  entriesToState,
  entriesFromData,
  extractTitle,
  mergeState,
  diffState,
  hasContent,
  emptyState,
} from './model.js';

export function characterSectionsFromParsed(parsed) {
  if (!parsed) return [];
  if (parsed.kind === 'characters') return parsed.characters ?? [];
  if (parsed.kind === 'lines') {
    return [{ title: parsed.title ?? '', entries: parsed.entries ?? [] }];
  }
  if (parsed.kind === 'json') {
    if (Array.isArray(parsed.data?.characters)) {
      return parsed.data.characters.map((item) => {
        const entries = Object.entries(item ?? {})
          .filter(([key]) => !['name', '姓名'].includes(key))
          .map(([key, value]) => ({ key, value, depth: 0 }));
        return { title: String(item?.name ?? item?.姓名 ?? ''), entries };
      });
    }
    const entries = entriesFromData(parsed.data);
    return [{ title: extractTitle(entries), entries }];
  }
  return [];
}

function characterKey(state) {
  return String(state?.identityKey || state?.title || '').trim().toLocaleLowerCase();
}

export function parsedToCharacterStates(parsed, meta = {}) {
  return characterSectionsFromParsed(parsed).map((section) => {
    const state = entriesToState(section.entries, {
      ...meta,
      title: section.title || extractTitle(section.entries),
    });
    return state;
  }).filter(hasContent);
}

/**
 * 同一角色的缺省条目沿用上次值；本轮未提及的角色也保留。
 * 若要清除条目，后续协议会使用显式删除操作，不能靠字段缺席猜测。
 */
export function mergeCharacterStates(previous = [], next = []) {
  const result = (previous ?? []).map((state) => ({ ...state }));
  for (const incoming of next ?? []) {
    const key = characterKey(incoming);
    if (!key) {
      result.push(incoming);
      continue;
    }
    const index = result.findIndex((item) => characterKey(item) === key);
    if (index < 0) result.push(incoming);
    else result[index] = mergeState(result[index], incoming);
  }
  return result;
}

export function diffCharacterStates(previous = [], next = []) {
  const before = new Map((previous ?? []).map((state) => [characterKey(state), state]));
  return (next ?? []).map((state) => ({
    title: state.title,
    changes: diffState(before.get(characterKey(state)) ?? null, state),
  }));
}

export function hasCharacterContent(states) {
  return Array.isArray(states) && states.some(hasContent);
}

export function emptyCharacterStates() {
  return [emptyState()];
}
