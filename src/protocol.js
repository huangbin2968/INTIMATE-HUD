/**
 * 文本协议：从 AI 回复里抽取状态条目。
 * 纯函数，不依赖 DOM / SillyTavern，可直接单测。
 *
 * 支持三种形态：
 *   1. <status>{ ...json... }</status>
 *   2. <status> 里的一行一条：姓名：X / |想法：… / ||子条目：…
 *   3. 回复末尾不带标签的同样行（严格模式：只认 `|` 开头或已知字段名）
 */
import { isKnownKey } from './keys.js';

const STATUS_RE = /<status(?:\s[^>]*)?>([\s\S]*?)<\/status>/gi;
const KV_RE = /([\u4e00-\u9fa5A-Za-z_][\u4e00-\u9fa5A-Za-z_ ]{0,11})\s*[:：]\s*([^;；,，|]{1,60})/g;
const KV_BLACKLIST = new Set(['http', 'https', 'ftp', 'file', 'data', 'www', 'mailto']);
const LINE_RE = /^(\|{0,6})\s*([^：:|\n]{1,24})\s*[:：]\s*(.+)$/;
const TITLE_RE = /^(姓名|名字|name)$/i;

/** 取出所有 <status> 块的内容（不含标签） */
export function extractStatusBlocks(text) {
  const src = String(text ?? '');
  const blocks = [];
  STATUS_RE.lastIndex = 0;
  let match;
  while ((match = STATUS_RE.exec(src)) !== null) {
    blocks.push(match[1]);
    if (STATUS_RE.lastIndex === match.index) STATUS_RE.lastIndex += 1;
  }
  return blocks;
}

function stripFence(raw) {
  return String(raw)
    .replace(/^\s*```[a-zA-Z]*\s*/, '')
    .replace(/\s*```\s*$/, '');
}

function tryParseObject(text) {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    return null;
  } catch {
    return null;
  }
}

/** 解析单个 <status> 块里的 JSON（带两级容错） */
export function parseStatusBlock(rawBlock) {
  let text = stripFence(rawBlock).trim();
  if (!text) return null;
  if (!text.startsWith('{')) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    text = text.slice(start, end + 1);
  }
  const direct = tryParseObject(text);
  if (direct) return { data: direct, repaired: false };

  const fixed = text.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"');
  const repaired = tryParseObject(fixed);
  return repaired ? { data: repaired, repaired: true } : null;
}

/** 一行里用分号连写的多个键值对拆开；不是「每段都像键值对」就整行保留 */
function splitPairs(line) {
  const parts = line.split(/[;；]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return [line];
  return parts.every((part) => LINE_RE.test(part)) ? parts : [line];
}

function readEntry(line) {
  const match = line.match(LINE_RE);
  if (!match) return null;

  const depth = match[1].length;
  const key = match[2].trim();
  const value = match[3].trim();
  if (!key || !value) return null;

  if (TITLE_RE.test(key)) {
    const title = value.split(/[｜|]/)[0].trim();
    return title ? { titleKey: true, title, key, value, depth } : null;
  }
  return { key, value, depth };
}

/**
 * 解析「键：值」条目行。
 * @param {string} text
 * @param {{strict?: boolean, minEntries?: number, maxLines?: number}} [options]
 *   strict: 行首没有 `|` 且键名不可识别时跳过（用于没有 <status> 包裹的兜底场景）
 */
export function parseStatusLines(text, options = {}) {
  const strict = options.strict === true;
  const minEntries = options.minEntries ?? (strict ? 2 : 1);
  const maxLines = options.maxLines ?? Infinity;

  const lines = String(text ?? '').split(/\r?\n/);
  const entries = [];
  let title = '';

  for (const raw of lines) {
    if (entries.length >= maxLines) break;
    const line = raw.trim().replace(/^[-*•]\s+/, '');
    if (!line) continue;

    for (const segment of splitPairs(line)) {
      const parsed = readEntry(segment);
      if (!parsed) continue;
      if (parsed.titleKey) {
        if (!title) title = parsed.title;
        continue;
      }
      if (strict && parsed.depth === 0 && !isKnownKey(parsed.key)) continue;
      entries.push({ key: parsed.key, value: parsed.value, depth: parsed.depth });
    }
  }

  if (entries.length < minEntries) return null;
  return { title, entries };
}

/** 数字、百分比、`78/100` 这类标量转成数值或 { value, max } */
export function coerceScalar(value) {
  const text = String(value ?? '').trim();
  if (!text) return text;

  const fraction = text.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)\s*%?$/);
  if (fraction) return { value: Number(fraction[1]), max: Number(fraction[2]) };

  const percent = text.match(/^(-?\d+(?:\.\d+)?)\s*%$/);
  if (percent) return { value: Number(percent[1]), max: 100 };

  const number = text.match(/^-?\d+(?:\.\d+)?$/);
  if (number) return Number(text);

  return text;
}

/**
 * 回复末尾的键值对兜底（单行 `HP：78；MP：30；好感度：62` 这种）。
 * 至少 2 对，或 1 对且键名可识别，才认为这是一行状态而不是普通叙述。
 */
export function parseKeyValueTail(text, options = {}) {
  const maxLines = Number(options.maxLines) || 3;
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-maxLines);
  if (lines.length === 0) return null;

  const pairs = new Map();
  for (const line of lines) {
    if (line.length > 160) continue;
    const cleaned = line.replace(/[*`]/g, '');
    KV_RE.lastIndex = 0;
    let match;
    while ((match = KV_RE.exec(cleaned)) !== null) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (!key || !value) continue;
      if (KV_BLACKLIST.has(key.toLowerCase())) continue;
      if (value.startsWith('//')) continue;
      pairs.set(key, value);
    }
  }
  if (pairs.size === 0) return null;

  const values = [...pairs.values()];
  const known = [...pairs.keys()].filter(isKnownKey).length;
  const numeric = values.filter((v) => /^-?\d+(?:\.\d+)?(?:\s*\/\s*-?\d+)?%?$/.test(v)).length;

  if (pairs.size < 2 && known === 0) return null;
  if (known === 0 && numeric < 2) return null;

  const data = {};
  for (const [key, value] of pairs) data[key] = coerceScalar(value);
  return data;
}

/**
 * 解析一个状态块中的多个角色分段。
 * 每个「姓名：」开启一份独立档案；子条目仍使用 | / || 层级。
 */
function parseCharacterSections(rawBlock) {
  const sections = [];
  let current = null;

  for (const raw of String(rawBlock ?? '').split(/\\r?\\n/)) {
    const line = raw.trim().replace(/^[-*•]\\s+/, '');
    if (!line) continue;
    const parsed = readEntry(line);
    if (!parsed) continue;

    if (parsed.titleKey) {
      if (current && current.entries.length) sections.push(current);
      current = { title: parsed.title, entries: [] };
      continue;
    }
    if (!current) current = { title: '', entries: [] };
    current.entries.push({ key: parsed.key, value: parsed.value, depth: parsed.depth });
  }

  if (current && current.entries.length) sections.push(current);
  return sections;
}

/**
 * 从回复中提取所有角色状态段。既支持一个 <status> 中多个姓名段，
 * 也支持同一回复中重复出现多个 <status> 块。
 */
export function parseStatusCharacters(text) {
  const sections = [];
  for (const block of extractStatusBlocks(text)) {
    const json = parseStatusBlock(block);
    if (json && Array.isArray(json.data.characters)) {
      for (const character of json.data.characters) {
        if (!character || typeof character !== 'object') continue;
        const title = String(character.name ?? character.姓名 ?? '').trim();
        const entries = Object.entries(character)
          .filter(([key]) => !['name', '姓名'].includes(key))
          .map(([key, value]) => ({
            key,
            value: value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? ''),
            depth: 0,
          }));
        if (title || entries.length) sections.push({ title, entries });
      }
      continue;
    }
    sections.push(...parseCharacterSections(block));
  }
  return sections.length ? sections : null;
}

/**
 * 统一入口。单角色保持旧协议，多角色返回 kind='characters'。
 */
export function parseStatus(text) {
  const multi = parseStatusCharacters(text);
  if (multi?.length > 1) {
    return { kind: 'characters', characters: multi, source: 'block', raw: null };
  }
  if (multi?.length === 1) {
    return {
      kind: 'lines',
      title: multi[0].title,
      entries: multi[0].entries,
      source: 'block',
      raw: null,
    };
  }

  const blocks = extractStatusBlocks(text);
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const json = parseStatusBlock(blocks[i]);
    if (json) {
      return { kind: 'json', data: json.data, source: 'block', repaired: json.repaired, raw: blocks[i] };
    }
    const lines = parseStatusLines(blocks[i], { strict: false });
    if (lines) {
      return { kind: 'lines', title: lines.title, entries: lines.entries, source: 'block', raw: blocks[i] };
    }
  }

  const source = String(text ?? '');
  const lines = parseStatusLines(source, { strict: true });
  if (lines) {
    return { kind: 'lines', title: lines.title, entries: lines.entries, source: 'tail', raw: null };
  }

  const kv = parseKeyValueTail(source);
  if (kv) return { kind: 'json', data: kv, source: 'tail', repaired: false, raw: null };

  return null;
}
