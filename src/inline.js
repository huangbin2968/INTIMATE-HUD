/**
 * 将解析后的角色档案直接渲染到对应聊天消息末尾。
 * 所有 AI 内容均通过 textContent 写入，绝不执行消息中的 HTML/CSS。
 */
const CARD_CLASS = 'dsb-inline-status';

function makeText(doc, tag, className, value) {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  element.textContent = String(value ?? '');
  return element;
}

function renderCharacter(doc, state, options = {}) {
  const card = doc.createElement('article');
  card.className = `${CARD_CLASS}__character`;

  const head = doc.createElement('header');
  head.className = `${CARD_CLASS}__character-head`;
  head.append(
    makeText(doc, 'span', `${CARD_CLASS}__icon`, '✦'),
    makeText(doc, 'strong', `${CARD_CLASS}__name`, state.title || '未命名角色'),
  );
  card.appendChild(head);

  if (state.chips?.length) {
    const chips = doc.createElement('div');
    chips.className = `${CARD_CLASS}__chips`;
    for (const item of state.chips) {
      const chip = doc.createElement('span');
      chip.className = `${CARD_CLASS}__chip`;
      chip.append(
        makeText(doc, 'i', '', item.key),
        makeText(doc, 'b', '', item.value),
      );
      chips.appendChild(chip);
    }
    card.appendChild(chips);
  }

  if (state.stats?.length) {
    const stats = doc.createElement('div');
    stats.className = `${CARD_CLASS}__stats`;
    for (const item of state.stats) {
      const row = doc.createElement('div');
      row.className = `${CARD_CLASS}__stat`;
      const label = makeText(doc, 'span', `${CARD_CLASS}__label`, item.label || item.key);
      const value = makeText(doc, 'b', `${CARD_CLASS}__value`,
        item.max ? `${item.value}/${item.max}` : item.value);
      row.append(label, value);
      if (item.max && Number.isFinite(item.value)) {
        const track = doc.createElement('span');
        track.className = `${CARD_CLASS}__track`;
        const fill = doc.createElement('i');
        fill.style.width = `${Math.max(0, Math.min(100, item.value / item.max * 100))}%`;
        track.appendChild(fill);
        row.appendChild(track);
      }
      stats.appendChild(row);
    }
    card.appendChild(stats);
  }

  if (state.rows?.length) {
    const rows = doc.createElement('div');
    rows.className = `${CARD_CLASS}__rows`;
    for (const item of state.rows) {
      const row = doc.createElement('div');
      row.className = `${CARD_CLASS}__row`;
      row.dataset.depth = String(Math.max(0, Math.min(5, Number(item.depth) || 0)));
      row.append(
        makeText(doc, 'span', `${CARD_CLASS}__row-key`, item.key),
        makeText(doc, 'p', `${CARD_CLASS}__row-value`, item.value),
      );
      rows.appendChild(row);
    }
    card.appendChild(rows);
  }

  if (state.tip && options.showTip !== false) {
    card.appendChild(makeText(doc, 'blockquote', `${CARD_CLASS}__tip`,
      `${state.tip.key} · ${state.tip.value}`));
  }
  return card;
}

function findMessage(doc, index) {
  const byAttribute = doc.querySelector(`.mes[mesid="${index}"]`)
    || doc.querySelector(`[mesid="${index}"]`);
  if (byAttribute) return byAttribute;
  const messages = doc.querySelectorAll('.mes');
  return messages[index] ?? null;
}

export function clearInlineStatuses(doc = globalThis.document) {
  if (!doc) return;
  doc.querySelectorAll(`.${CARD_CLASS}`).forEach((element) => element.remove());
}

/**
 * snapshots: [{ messageIndex, characters: [state, ...] }]
 * 每条消息渲染其发生时点的完整角色快照。
 */
export function renderInlineStatuses(snapshots, doc = globalThis.document, options = {}) {
  if (!doc) return 0;
  clearInlineStatuses(doc);
  let count = 0;

  for (const snapshot of snapshots ?? []) {
    const message = findMessage(doc, snapshot.messageIndex);
    if (!message) continue;
    const content = message.querySelector('.mes_text, .mes_text p:last-child') ?? message;
    const group = doc.createElement('section');
    group.className = CARD_CLASS;
    group.setAttribute('aria-label', '📋动态状态栏');

    const title = makeText(doc, 'div', `${CARD_CLASS}__title`, '📋动态状态栏');
    group.appendChild(title);
    for (const state of snapshot.characters ?? []) {
      if (!state) continue;
      group.appendChild(renderCharacter(doc, state, options));
    }
    if (!group.querySelector(`.${CARD_CLASS}__character`)) continue;

    content.insertAdjacentElement('afterend', group);
    count += 1;
  }
  return count;
}
