import test from 'node:test';
import assert from 'node:assert/strict';

import { StateStore } from '../src/store.js';

const state = {
  title: '莉',
  chips: [],
  stats: [],
  rows: [],
  tip: null,
  meta: { source: 'block', messageIndex: 2, at: 1 },
};

test('写入并读回聊天元数据', () => {
  const metadata = {};
  let saves = 0;
  const context = {
    chatMetadata: metadata,
    saveMetadata: () => {
      saves += 1;
    },
  };
  const store = new StateStore(() => context);

  store.save(state);
  assert.equal(metadata['dynamic-status-bar'].title, '莉');
  assert.equal(saves, 1);

  const loaded = store.load();
  assert.equal(loaded.title, '莉');
  assert.equal(loaded.meta.messageIndex, 2);
});

test('clear 删除键并清空内存状态', () => {
  const metadata = { 'dynamic-status-bar': { title: 'x' } };
  const store = new StateStore(() => ({ chatMetadata: metadata }));

  store.clear();
  assert.equal(metadata['dynamic-status-bar'], undefined);
  assert.equal(store.state, null);
});

test('没有 chatMetadata 时不抛错', () => {
  const store = new StateStore(() => ({}));
  assert.doesNotThrow(() => store.save(state));
  // 元数据不可用时不落盘，但内存里的状态仍保留，供本次会话使用
  assert.equal(store.load()?.title, '莉');
});
