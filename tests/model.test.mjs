import test from 'node:test';
import assert from 'node:assert/strict';

import {
  entriesToState,
  entriesFromData,
  extractTitle,
  toNumeric,
  mergeState,
  diffState,
  fingerprint,
  hasContent,
  summaryOf,
} from '../src/model.js';

const sample = [
  { key: '时间', value: '19:20', depth: 0 },
  { key: '地点', value: '旧城区 · 钟楼', depth: 0 },
  { key: 'HP', value: '78/100', depth: 0 },
  { key: '好感', value: 62, depth: 0 },
  { key: '想法', value: '他应该没看出我藏了什么', depth: 1 },
  { key: '当前形象', value: '围裙还没解，袖口沾着面粉', depth: 1 },
  { key: '短评', value: '嘴上赶人，手上却把门留了一条缝。', depth: 0 },
];

test('条目分类到 chips / stats / rows / tip', () => {
  const state = entriesToState(sample, { source: 'block', messageIndex: 3, at: 1, title: '莉丝婕' });
  assert.equal(state.title, '莉丝婕');
  assert.deepEqual(state.chips.map((c) => c.key), ['时间', '地点']);
  assert.deepEqual(state.stats.map((s) => s.key), ['HP', '好感']);
  assert.equal(state.stats[0].value, 78);
  assert.equal(state.stats[0].max, 100);
  assert.equal(state.stats[1].max, 100);
  assert.deepEqual(state.rows.map((r) => r.key), ['想法', '当前形象']);
  assert.equal(state.rows[0].depth, 1);
  assert.equal(state.tip.key, '短评');
});

test('数值解析覆盖三种写法', () => {
  assert.deepEqual(toNumeric('78/100'), { value: 78, max: 100 });
  assert.deepEqual(toNumeric(62), { value: 62, max: null });
  assert.deepEqual(toNumeric({ value: 30, max: 60 }), { value: 30, max: 60 });
  assert.equal(toNumeric('不算数'), null);
});

test('JSON 对象摊平成条目并保留层级', () => {
  const entries = entriesFromData({
    姓名: '莉丝婕',
    环境: { 时间: '19:20', 地点: '钟楼' },
    hp: { value: 78, max: 100 },
    想法: '他应该没看出我藏了什么',
  });
  const keys = entries.map((e) => e.key);
  assert.ok(keys.includes('时间'));
  assert.ok(keys.includes('hp'));
  assert.equal(extractTitle([{ key: '姓名', value: '莉丝婕' }]), '莉丝婕');
});

test('合并时保留上一轮缺省字段', () => {
  const first = entriesToState(sample);
  const second = entriesToState([
    { key: '时间', value: '21:05' },
    { key: 'HP', value: '64/100' },
  ]);
  const merged = mergeState(first, second);
  assert.equal(merged.chips.find((c) => c.key === '时间').value, '21:05');
  assert.equal(merged.chips.find((c) => c.key === '地点').value, '旧城区 · 钟楼');
  assert.equal(merged.stats.find((s) => s.key === 'HP').value, 64);
  assert.equal(merged.tip.value, first.tip.value);
});

test('变化计算给出数值增量与文本变化', () => {
  const before = entriesToState(sample);
  const after = entriesToState([
    ...sample.filter((e) => e.key !== 'HP' && e.key !== '时间'),
    { key: 'HP', value: '70/100' },
    { key: '时间', value: '21:05' },
  ]);
  const changes = diffState(before, after);
  const hp = changes.find((c) => c.key === 'HP');
  assert.equal(hp.delta, -8);
  const time = changes.find((c) => c.key === '时间');
  assert.equal(time.group, 'chips');
});

test('指纹只在内容变化时改变', () => {
  const a = entriesToState(sample);
  const b = entriesToState(sample);
  const c = entriesToState([...sample, { key: '天气', value: '小雨' }]);
  assert.equal(fingerprint(a), fingerprint(b));
  assert.notEqual(fingerprint(a), fingerprint(c));
});

test('空状态与摘要', () => {
  const empty = entriesToState([]);
  assert.equal(hasContent(empty), false);
  assert.equal(hasContent(entriesToState(sample)), true);

  const summary = summaryOf(entriesToState(sample), 2);
  assert.deepEqual(summary.map((s) => s.label), ['生命', '好感']);
});
