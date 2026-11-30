/**
 * 关键词表：文本协议与变量归一化共用。
 * 纯数据 + 纯函数，不依赖 DOM / SillyTavern。
 */

export const ENV_FIELDS = {
  date: ['日期', 'date', '天数', '第几天'],
  time: ['时间', 'time', '时刻', '时段'],
  location: ['地点', '位置', 'location', '所在位置', '场景', '区域', '地图'],
  weather: ['天气', 'weather', '气候'],
};

export const STAT_FIELDS = {
  hp: ['hp', '生命', '血量', '生命值', '血量值', 'health'],
  mp: ['mp', '魔力', '魔法', '法力', 'mana', '灵力'],
  stamina: ['体力', '耐力', '精力', 'stamina'],
  sanity: ['精神', '理智', 'sanity', '精神值', '理智值'],
};

export const RELATION_FIELDS = {
  affection: ['好感度', '好感', 'affection', '亲密', '关系'],
  trust: ['信任', '信赖', 'trust'],
  obedience: ['服从', '顺从', 'obedience'],
};

export const RESOURCE_FIELDS = {
  money: ['金币', '金钱', '现金', 'money', 'gold', '余额', '积分'],
  items: ['物品', '背包', 'items', 'inventory', '库存', '携带物'],
};

export const DEFAULT_MAX = { hp: 100, mp: 100, stamina: 100, sanity: 100 };

export const FIELD_LABELS = {
  hp: '生命',
  mp: '魔力',
  stamina: '体力',
  sanity: '精神',
  affection: '好感',
  trust: '信任',
  obedience: '服从',
  money: '金币',
  date: '日期',
  time: '时间',
  location: '地点',
  weather: '天气',
};

export const EXTRA_KNOWN = ['等级', '经验', '经验值', '状态', '职业', '称号'];

/** 统一键名：去空白、转小写 */
export function normalizeKey(key) {
  return String(key ?? '').trim().replace(/\s+/g, '').toLowerCase();
}

/**
 * 在字段表里查找键名对应字段。
 * 先精确匹配，再按中文短语后缀匹配（如「当前体力」→ stamina）。
 */
export function matchField(table, key) {
  const k = normalizeKey(key);
  if (!k) return null;
  for (const [field, words] of Object.entries(table)) {
    for (const word of words) {
      if (k === normalizeKey(word)) return field;
    }
  }
  for (const [field, words] of Object.entries(table)) {
    for (const word of words) {
      const w = normalizeKey(word);
      if (w.length >= 2 && (k.endsWith(w) || k.startsWith(w))) return field;
    }
  }
  return null;
}

/** 是否是能识别的状态字段（用于键值对兜底时降低误判） */
export function isKnownKey(key) {
  const k = normalizeKey(key);
  if (!k) return false;
  if (EXTRA_KNOWN.includes(k)) return true;
  for (const table of [ENV_FIELDS, STAT_FIELDS, RELATION_FIELDS, RESOURCE_FIELDS]) {
    if (matchField(table, k)) return true;
  }
  return false;
}
