import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findLatestStatus,
  toEntries,
  toCharacterEntries,
  lastAssistantIndex,
  detectVariableSource,
  readVariablesFor,
} from '../src/adapter.js';

const chat = [
  { is_user: true, mes: '你好' },
  { is_user: false, mes: '夜深了。\n<status>\n姓名：莉丝婕\n|想法：他还不走\n</status>' },
  { is_user: true, mes: '再来一杯' },
  { is_user: false, mes: '只是普通回复。' },
];

test('从后往前找到最近的状态块', () => {
  const found = findLatestStatus(chat);
  assert.equal(found.index, 1);
  const normalized = toEntries(found.parsed);
  assert.equal(normalized.title, '莉丝婕');
  assert.equal(normalized.entries[0].key, '想法');
});

test('多角色状态被归一化为独立角色列表', () => {
  const parsed = {
    kind: 'characters',
    characters: [
      { title: '甲', entries: [{ key: '想法', value: '第一份', depth: 0 }] },
      { title: '乙', entries: [{ key: '想法', value: '第二份', depth: 0 }] },
    ],
  };
  const result = toCharacterEntries(parsed);
  assert.equal(result.length, 2);
  assert.equal(result[0].title, '甲');
  assert.equal(result[1].entries[0].value, '第二份');

  const legacy = toCharacterEntries({ kind: 'lines', title: '旧角色', entries: [] });
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].title, '旧角色');
});

test('最近一条 AI 消息下标', () => {
  assert.equal(lastAssistantIndex(chat), 3);
  assert.equal(lastAssistantIndex([]), -1);
});

test('变量源探测与读取', async () => {
  const helperWin = {
    TavernHelper: {
      getVariables: async ({ message_id: messageId }) => ({ stat_data: { hp: messageId } }),
    },
  };
  assert.equal(detectVariableSource(helperWin).kind, 'tavern-helper');
  assert.deepEqual(await readVariablesFor(2, helperWin), { stat_data: { hp: 2 } });

  const mvuWin = { Mvu: { getMvuData: () => ({ stat_data: { hp: 9 } }) } };
  assert.equal(detectVariableSource(mvuWin).kind, 'mvu');
  assert.deepEqual(await readVariablesFor(0, mvuWin), { stat_data: { hp: 9 } });

  assert.equal(detectVariableSource({}), null);
  assert.equal(await readVariablesFor(0, {}), null);
});

test('变量接口抛错时返回 null', async () => {
  const broken = {
    TavernHelper: {
      getVariables: () => {
        throw new Error('nope');
      },
    },
  };
  assert.equal(await readVariablesFor(0, broken), null);
});
