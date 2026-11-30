/**
 * 悬浮 HUD：创建、渲染、动画、拖动、折叠。
 * 只读状态模型，不碰聊天与设置存储。
 */
import { hasContent, summaryOf } from './model.js';

const ROOT_ID = 'dsb-hud';
const POS_KEY = 'dsb:pos';
const COLLAPSE_KEY = 'dsb:collapsed';
const THEME_KEY = 'dsb:theme';
const SOURCE_LABELS = {
  block: '消息块',
  tail: '尾部条目',
  vars: '变量',
  cache: '缓存',
  none: '—',
};

const TEMPLATE = `
  <header class="dsb-hud__head" data-drag>
    <div class="dsb-hud__avatar" aria-hidden="true">📋</div>
    <div class="dsb-hud__titles">
      <b class="dsb-hud__name" data-ref="title">动态状态栏</b>
      <span class="dsb-hud__sub" data-ref="subtitle">等待状态数据</span>
    </div>
    <div class="dsb-hud__actions">
      <button class="dsb-hud__btn" type="button" data-act="theme" title="切换主题">◐</button>
      <button class="dsb-hud__btn" type="button" data-act="collapse" title="折叠">▾</button>
    </div>
  </header>
  <div class="dsb-hud__summary" data-ref="summary" hidden></div>
  <div class="dsb-hud__body" data-ref="body">
    <div class="dsb-hud__chips" data-ref="chips" hidden></div>
    <div class="dsb-hud__stats" data-ref="stats" hidden></div>
    <div class="dsb-hud__rows" data-ref="rows" hidden></div>
    <blockquote class="dsb-hud__tip" data-ref="tip" hidden></blockquote>
    <div class="dsb-hud__empty" data-ref="empty">
      还没有状态数据。<br />
      把 <code>&lt;status&gt;</code> 条目块放进 AI 回复末尾即可。
    </div>
  </div>
  <footer class="dsb-hud__foot">
    <span class="dsb-hud__src" data-ref="source">—</span>
    <span class="dsb-hud__time" data-ref="updated"></span>
  </footer>
`;

function safeStorage(doc) {
  try {
    return doc.defaultView?.localStorage ?? null;
  } catch {
    return null;
  }
}

function readJson(storage, key) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function luminance(color) {
  const match = String(color).match(/rgba?\(([^)]+)\)/i);
  if (!match) return 0;
  const [r, g, b] = match[1].split(',').map((part) => Number(part.trim()));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function createHud(options = {}) {
  const doc = options.document ?? (typeof document !== 'undefined' ? document : null);
  if (!doc || doc.getElementById(ROOT_ID)) return null;

  const storage = safeStorage(doc);
  const root = doc.createElement('section');
  root.id = ROOT_ID;
  root.className = 'dsb-hud';
  root.dataset.theme = 'dark';
  root.setAttribute('aria-label', '动态状态栏');
  root.innerHTML = TEMPLATE;
  doc.body.appendChild(root);

  const refs = {};
  root.querySelectorAll('[data-ref]').forEach((el) => {
    refs[el.dataset.ref] = el;
  });

  const head = root.querySelector('[data-drag]');
  const collapseBtn = root.querySelector('[data-act="collapse"]');
  const themeBtn = root.querySelector('[data-act="theme"]');
  const timers = new Set();

  let state = null;
  let previous = null;
  const view = doc.defaultView;
  let theme = storage?.getItem(THEME_KEY) || 'auto';
  const storedCollapse = storage?.getItem(COLLAPSE_KEY);
  let collapsed = storedCollapse === null || storedCollapse === undefined
    ? view.innerWidth <= 720
    : storedCollapse === '1';
  let drag = null;

  function later(fn, delay) {
    const timer = doc.defaultView.setTimeout(() => {
      timers.delete(timer);
      fn();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function resolveTheme() {
    if (theme !== 'auto') return theme;
    try {
      const bg = doc.defaultView.getComputedStyle(doc.body).backgroundColor;
      return luminance(bg) > 0.55 ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  function applyTheme() {
    root.dataset.theme = resolveTheme();
  }

  function applyCollapsed() {
    root.classList.toggle('is-collapsed', collapsed);
    collapseBtn.textContent = collapsed ? '▸' : '▾';
    refs.summary.hidden = !collapsed;
    refs.body.hidden = collapsed;
    storage?.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
  }

  /** 手机端把卡片垫在输入框上方，避免挡住发送按钮 */
  function applyMobileDock() {
    if (!view) return;
    if (view.innerWidth > 720) {
      root.style.bottom = '';
      return;
    }
    let height = 0;
    try {
      height = doc.getElementById('send_form')?.getBoundingClientRect?.().height ?? 0;
    } catch {
      /* 忽略 */
    }
    root.style.bottom = `${Math.max(10, Math.round(height) + 10)}px`;
  }

  function setTheme(next) {
    theme = next || 'auto';
    storage?.setItem(THEME_KEY, theme);
    applyTheme();
  }

  function cycleTheme() {
    const order = ['auto', 'dark', 'light'];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  }

  function tweenNumber(el, from, to) {
    const view = doc.defaultView;
    const duration = 320;
    if (!options.animation || !view?.requestAnimationFrame || from === to) {
      el.textContent = String(to);
      return;
    }
    const start = view.performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(from + (to - from) * eased));
      if (progress < 1) view.requestAnimationFrame(step);
    };
    view.requestAnimationFrame(step);
  }

  function addDelta(row, delta) {
    if (!options.animation || !delta) return;
    const badge = doc.createElement('span');
    badge.className = `dsb-hud__delta ${delta > 0 ? 'is-up' : 'is-down'}`;
    badge.textContent = `${delta > 0 ? '+' : ''}${delta}`;
    row.appendChild(badge);
    later(() => badge.remove(), 1000);
  }

  function renderSummary(next) {
    refs.summary.replaceChildren();
    for (const item of summaryOf(next, 3)) {
      const chip = doc.createElement('span');
      chip.className = 'dsb-hud__summary-chip';
      const label = doc.createElement('em');
      label.textContent = item.label;
      const value = doc.createElement('b');
      value.textContent = item.max ? `${item.value}/${item.max}` : String(item.value);
      chip.append(label, value);
      refs.summary.appendChild(chip);
    }
  }

  function renderChips(next) {
    refs.chips.replaceChildren();
    refs.chips.hidden = next.chips.length === 0;
    for (const item of next.chips) {
      const chip = doc.createElement('span');
      chip.className = 'dsb-hud__chip';
      const label = doc.createElement('i');
      label.textContent = item.key;
      const value = doc.createElement('span');
      value.textContent = item.value;
      chip.append(label, value);
      refs.chips.appendChild(chip);
    }
  }

  function renderStats(next, changes) {
    const changeMap = new Map(changes.filter((c) => c.group === 'stats').map((c) => [c.key, c]));
    const prevMap = new Map((previous?.stats ?? []).map((item) => [item.key, item]));

    refs.stats.replaceChildren();
    refs.stats.hidden = next.stats.length === 0;

    for (const item of next.stats) {
      const row = doc.createElement('div');
      row.className = 'dsb-hud__stat';
      row.dataset.key = item.key;

      const label = doc.createElement('span');
      label.className = 'dsb-hud__stat-label';
      label.textContent = item.label;

      const track = doc.createElement('div');
      track.className = 'dsb-hud__bar';
      const fill = doc.createElement('i');
      fill.className = 'dsb-hud__fill';
      const ratio = item.max ? clamp01(item.value / item.max) : null;
      const prev = prevMap.get(item.key);
      if (ratio !== null) {
        const prevRatio = prev?.max ? clamp01(prev.value / prev.max) : ratio;
        fill.style.width = `${prevRatio * 100}%`;
        track.appendChild(fill);
        doc.defaultView.requestAnimationFrame(() => {
          fill.style.width = `${ratio * 100}%`;
        });
        if (ratio < 0.25) fill.classList.add('is-low');
      } else {
        fill.style.width = '0%';
        track.classList.add('is-plain');
        track.appendChild(fill);
      }

      const number = doc.createElement('span');
      number.className = 'dsb-hud__num';
      const value = doc.createElement('b');
      const max = doc.createElement('small');
      value.textContent = String(prev ? prev.value : item.value);
      if (item.max) max.textContent = `/${item.max}`;
      number.append(value, max);

      const change = changeMap.get(item.key);
      if (change && typeof change.from === 'number' && typeof change.to === 'number') {
        tweenNumber(value, change.from, change.to);
        addDelta(row, change.delta);
      } else {
        value.textContent = String(item.value);
      }

      row.append(label, track, number);
      refs.stats.appendChild(row);
    }
  }

  function renderRows(next, changes) {
    const changed = new Set(changes.filter((c) => c.group === 'rows').map((c) => c.key));
    refs.rows.replaceChildren();
    refs.rows.hidden = next.rows.length === 0;

    for (const item of next.rows) {
      const row = doc.createElement('div');
      row.className = 'dsb-hud__row';
      row.dataset.depth = String(Math.min(2, item.depth || 0));
      if (changed.has(item.key)) row.classList.add('is-changed');

      const label = doc.createElement('span');
      label.className = 'dsb-hud__row-label';
      label.textContent = item.key;

      const text = doc.createElement('p');
      text.className = 'dsb-hud__row-value';
      text.textContent = item.value;

      row.append(label, text);
      refs.rows.appendChild(row);
    }
  }

  function renderTip(next) {
    const tip = next.tip;
    refs.tip.hidden = !tip || options.showTip === false;
    refs.tip.textContent = tip ? `${tip.key} · ${tip.value}` : '';
  }

  function renderFooter(next) {
    refs.source.textContent = SOURCE_LABELS[next.meta?.source] ?? SOURCE_LABELS.none;
    if (next.meta?.at) {
      const time = new Date(next.meta.at);
      const hh = String(time.getHours()).padStart(2, '0');
      const mm = String(time.getMinutes()).padStart(2, '0');
      refs.updated.textContent = `${hh}:${mm} 更新`;
    } else {
      refs.updated.textContent = '';
    }
  }

  function update(next, changes = []) {
    const empty = !hasContent(next);
    previous = state;
    state = next;

    refs.empty.hidden = !empty;
    refs.title.textContent = next.title || '动态状态栏';
    refs.subtitle.textContent = empty ? '等待状态数据' : `📋动态状态栏${next.title ? '' : ' · 未命名'}`;

    renderChips(next);
    renderStats(next, empty ? [] : changes);
    renderRows(next, empty ? [] : changes);
    renderTip(next);
    renderSummary(next);
    renderFooter(next);
    applyCollapsed();
    return state;
  }

  function onPointerDown(event) {
    if (event.target.closest('button')) return;
    if (doc.defaultView.innerWidth <= 720) return;
    const rect = root.getBoundingClientRect();
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, width: rect.width };
    root.classList.add('is-dragging');
    head.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!drag) return;
    const x = Math.max(8, Math.min(event.clientX - drag.dx, doc.defaultView.innerWidth - drag.width - 8));
    const y = Math.max(8, Math.min(event.clientY - drag.dy, doc.defaultView.innerHeight - 72));
    root.style.left = `${x}px`;
    root.style.top = `${y}px`;
    root.style.right = 'auto';
    root.style.bottom = 'auto';
  }

  function onPointerUp() {
    if (!drag) return;
    drag = null;
    root.classList.remove('is-dragging');
    const rect = root.getBoundingClientRect();
    storage?.setItem(POS_KEY, JSON.stringify({ x: Math.round(rect.left), y: Math.round(rect.top) }));
  }

  function onResize() {
    applyMobileDock();
    if (view.innerWidth <= 720) {
      root.style.left = '';
      root.style.top = '';
      root.style.right = '';
      return;
    }
    const rect = root.getBoundingClientRect();
    if (rect.right <= view.innerWidth && rect.bottom <= view.innerHeight) return;
    root.style.left = `${Math.max(8, Math.min(rect.left, view.innerWidth - rect.width - 8))}px`;
    root.style.top = `${Math.max(8, Math.min(rect.top, view.innerHeight - 72))}px`;
    root.style.right = 'auto';
  }

  head.addEventListener('pointerdown', onPointerDown);
  head.addEventListener('pointermove', onPointerMove);
  head.addEventListener('pointerup', onPointerUp);
  head.addEventListener('pointercancel', onPointerUp);
  collapseBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    applyCollapsed();
  });
  themeBtn.addEventListener('click', cycleTheme);
  doc.defaultView.addEventListener('resize', onResize);

  const saved = readJson(storage, POS_KEY);
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    root.style.left = `${saved.x}px`;
    root.style.top = `${saved.y}px`;
    root.style.right = 'auto';
  }

  applyTheme();
  applyMobileDock();
  applyCollapsed();

  function destroy() {
    for (const timer of timers) doc.defaultView.clearTimeout(timer);
    timers.clear();
    head.removeEventListener('pointerdown', onPointerDown);
    head.removeEventListener('pointermove', onPointerMove);
    head.removeEventListener('pointerup', onPointerUp);
    head.removeEventListener('pointercancel', onPointerUp);
    doc.defaultView.removeEventListener('resize', onResize);
    root.remove();
  }

  return {
    root,
    update,
    setTheme,
    cycleTheme,
    destroy,
  };
}
