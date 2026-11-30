/**
 * 每个聊天一份状态缓存：优先写 chatMetadata，刷新页面后还能恢复。
 */
const DEFAULT_KEY = 'dynamic-status-bar';

function pickState(state) {
  if (!state) return null;
  return {
    title: state.title ?? '',
    chips: state.chips ?? [],
    stats: state.stats ?? [],
    rows: state.rows ?? [],
    tip: state.tip ?? null,
    meta: state.meta ?? null,
  };
}

export class StateStore {
  constructor(getContext, key = DEFAULT_KEY) {
    this.getContext = typeof getContext === 'function' ? getContext : () => null;
    this.key = key;
    this.state = null;
  }

  load() {
    try {
      const metadata = this.getContext()?.chatMetadata;
      const saved = metadata?.[this.key];
      if (saved && typeof saved === 'object') {
        this.state = pickState(saved);
        return this.state;
      }
    } catch {
      /* 忽略 */
    }
    return this.state;
  }

  save(state) {
    this.state = pickState(state);
    try {
      const context = this.getContext();
      if (!context?.chatMetadata) return;
      context.chatMetadata[this.key] = this.state;
      const save = context.saveMetadata;
      if (typeof save === 'function') save();
    } catch {
      /* 忽略 */
    }
  }

  clear() {
    this.state = null;
    try {
      const context = this.getContext();
      if (context?.chatMetadata && this.key in context.chatMetadata) {
        delete context.chatMetadata[this.key];
        if (typeof context.saveMetadata === 'function') context.saveMetadata();
      }
    } catch {
      /* 忽略 */
    }
  }
}
