/**
 * 状态模型：把解析出来的条目归一化成 HUD 能直接渲染的结构。
 * 纯函数，不依赖 DOM / SillyTavern，可直接单测。
 *
 * state = {
 *   title: string,              // 角色名
 *   chips: [{ key, value }],    // 时间 / 地点 / 天气这类短文本
 *   stats: [{ key, label, value, max }],  // 数值条目，max 为 null 时只显示数字
 *   rows:  [{ key, value, depth }],       // 其余文本条目（可缩进）
 *   tip:   { key, value } | null,         // 上帝视角短评
 *   meta:  { source, messageIndex, at }
 * }
 */
import { ENV_FIELDS, STAT_FIELDS, RELATION_FIELDS, RESOURCE_FIELDS, DEFAULT_MAX, FIELD_LABELS, matchField } from './keys.js';

const TIP_RE = /^(短评|点评|tip|tips|旁白|注)$/i;
const CHIP_RE = /^(环境|氛围|场合)$/;
const TEXT_METRICS = new Set(['等级', '经验', '经验值', '称号']);

export function emptyState() {
  return {
    title: '',
    identityKey: '',
    chips: [],
    stats: [],
    rows: [],
    tip: null,
    meta: { source: null, messageIndex: -1, at: 0 },
  };
}

/** 把任意值转成 { value, max }；不是数值返回 null */
export function toNumeric(value) {
  if (value === null || value === undefined) return null;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? { value, max: null } : null;
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    const inner = value.value ?? value.当前 ?? value.数值 ?? value.value_now;
    if (inner === undefined) return null;
    const base = toNumeric(inner);
    if (!base) return null;
    const maxRaw = value.max ?? value.最大 ?? value.上限 ?? value.max_value;
    const max = toNumeric(maxRaw);
    return { value: base.value, max: max ? max.value : base.max };
  }

  if (typeof value === 'string') {
    const text = value.trim();
    const match = text.match(/^(-?\d+(?:\.\d+)?)\s*(?:\/\s*(-?\d+(?:\.\d+)?))?\s*%?$/);
    if (!match) return null;
    return { value: Number(match[1]), max: match[2] !== undefined ? Number(match[2]) : null };
  }

  return null;
}

function defaultMaxFor(key) {
  const statField = matchField(STAT_FIELDS, key);
  if (statField) return DEFAULT_MAX[statField] ?? 100;
  if (matchField(RELATION_FIELDS, key)) return 100;
  return null;
}

function labelFor(key) {
  const statField = matchField(STAT_FIELDS, key);
  if (statField) return FIELD_LABELS[statField] ?? key;
  const relField = matchField(RELATION_FIELDS, key);
  if (relField) return FIELD_LABELS[relField] ?? key;
  const money = matchField(RESOURCE_FIELDS, key);
  if (money === 'money') return FIELD_LABELS.money;
  return key;
}

function valueToText(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map((item) => valueToText(item)).filter(Boolean).join('、');
  if (typeof value === 'object') {
    const candidate = value.value ?? value.当前 ?? value.数值;
    if (candidate !== undefined && typeof candidate !== 'object') return String(candidate);
    return '';
  }
  return String(value);
}

function upsert(list, entry) {
  const index = list.findIndex((item) => item.key === entry.key);
  if (index >= 0) list[index] = { ...list[index], ...entry };
  else list.push(entry);
}

/**
 * 条目 → 状态。相同 key 以后出现的为准，但保留首次出现的位置。
 */
export function entriesToState(entries, meta = {}) {
  const state = emptyState();
  state.meta = {
    source: meta.source ?? null,
    messageIndex: meta.messageIndex ?? -1,
    at: meta.at ?? 0,
  };
  state.title = String(meta.title ?? '').trim();
  const identity = (entries ?? []).find((entry) => /^(档案ID|角色ID|character_id)$/i.test(String(entry?.key ?? '').trim()));
  state.identityKey = identity ? valueToText(identity.value) : '';

  for (const raw of entries ?? []) {
    if (!raw || raw.key === undefined) continue;
    const key = String(raw.key).trim();
    if (!key || /^(档案ID|角色ID|character_id)$/i.test(key)) continue;
    const depth = Number(raw.depth) || 0;

    if (matchField(ENV_FIELDS, key) || CHIP_RE.test(key)) {
      const text = valueToText(raw.value);
      if (text) upsert(state.chips, { key, value: text });
      continue;
    }

    if (TIP_RE.test(key)) {
      const text = valueToText(raw.value);
      if (text) state.tip = { key, value: text };
      continue;
    }

    if (!TEXT_METRICS.has(key)) {
      const numeric = toNumeric(raw.value);
      if (numeric) {
        const max = numeric.max ?? defaultMaxFor(key);
        upsert(state.stats, {
          key,
          label: labelFor(key),
          value: numeric.value,
          max: Number.isFinite(max) && max > 0 ? max : null,
        });
        continue;
      }
    }

    const text = valueToText(raw.value);
    if (text) upsert(state.rows, { key, value: text, depth });
  }

  return state;
}

/** 把 JSON 对象摊平成条目（供 adapter 与测试复用） */
export function entriesFromData(data, depth = 0, path = [], out = []) {
  if (data === null || data === undefined || depth > 5) return out;

  if (typeof data !== 'object' || Array.isArray(data)) {
    if (path.length === 0) return out;
    out.push({ key: path[path.length - 1], value: data, depth: Math.max(0, path.length - 2) });
    return out;
  }

  const scalar = data.value ?? data.当前 ?? data.数值;
  if (scalar !== undefined && (typeof scalar === 'number' || typeof scalar === 'string')) {
    if (path.length === 0) return out;
    out.push({ key: path[path.length - 1], value: data, depth: Math.max(0, path.length - 2) });
    return out;
  }

  for (const [key, value] of Object.entries(data)) {
    const nextPath = [...path, key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      entriesFromData(value, depth + 1, nextPath, out);
    } else {
      out.push({ key, value, depth: Math.max(0, nextPath.length - 2) });
    }
  }
  return out;
}

/** 名字类字段从条目里提升为标题 */
export function extractTitle(entries, fallback = '') {
  for (const entry of entries ?? []) {
    if (/^(姓名|名字|name)$/i.test(String(entry.key ?? ''))) {
      const text = valueToText(entry.value);
      if (text) return text.split(/[｜|]/)[0].trim();
    }
  }
  return fallback;
}

function mergeList(base, next) {
  const result = base.map((item) => ({ ...item }));
  for (const item of next) upsert(result, item);
  return result;
}

/** 新一轮只带部分字段时，缺的字段沿用上一次的值 */
export function mergeState(previous, next) {
  if (!previous) return next ?? emptyState();
  if (!next) return previous;

  return {
    title: next.title || previous.title,
    identityKey: next.identityKey || previous.identityKey || '',
    chips: mergeList(previous.chips, next.chips),
    stats: mergeList(previous.stats, next.stats),
    rows: mergeList(previous.rows, next.rows),
    tip: next.tip ?? previous.tip,
    meta: next.meta ?? previous.meta,
  };
}

/** 计算变化，用于数字滚动与角标动画 */
export function diffState(previous, next) {
  const changes = [];
  if (!previous || !next) return changes;

  const prevStats = new Map(previous.stats.map((item) => [item.key, item]));
  for (const item of next.stats) {
    const before = prevStats.get(item.key);
    if (!before) continue;
    if (typeof before.value === 'number' && typeof item.value === 'number' && before.value !== item.value) {
      changes.push({
        group: 'stats',
        key: item.key,
        from: before.value,
        to: item.value,
        delta: item.value - before.value,
      });
    }
  }

  const textGroups = [
    ['chips', previous.chips, next.chips],
    ['rows', previous.rows, next.rows],
  ];
  for (const [group, beforeList, afterList] of textGroups) {
    const beforeMap = new Map(beforeList.map((item) => [item.key, item.value]));
    for (const item of afterList) {
      const before = beforeMap.get(item.key);
      if (before !== undefined && before !== item.value) {
        changes.push({ group, key: item.key, from: before, to: item.value });
      }
    }
  }

  if (previous.tip && next.tip && previous.tip.value !== next.tip.value) {
    changes.push({ group: 'tip', key: next.tip.key, from: previous.tip.value, to: next.tip.value });
  }

  return changes;
}

export function fingerprint(state) {
  if (!state) return '';
  return JSON.stringify({
    title: state.title,
    identityKey: state.identityKey || '',
    chips: state.chips,
    stats: state.stats,
    rows: state.rows,
    tip: state.tip,
  });
}

export function hasContent(state) {
  if (!state) return false;
  return Boolean(state.title || state.chips.length || state.stats.length || state.rows.length || state.tip);
}

/** 折叠态用的摘要 */
export function summaryOf(state, limit = 3) {
  if (!state) return [];
  const stats = state.stats.slice(0, limit).map((item) => ({
    label: item.label,
    value: item.value,
    max: item.max,
  }));
  if (stats.length >= limit) return stats;
  const room = limit - stats.length;
  const chips = state.chips.slice(0, room).map((item) => ({ label: item.key, value: item.value, max: null }));
  return [...stats, ...chips];
}
