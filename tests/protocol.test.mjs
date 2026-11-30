import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractStatusBlocks,
  parseStatusBlock,
  parseStatusLines,
  parseStatus,
  parseKeyValueTail,
  coerceScalar,
  parseStatusCharacters,
} from '../src/protocol.js';

test('提取所有 <status> 块', () => {
  const text = '正文\n<status>{"hp":1}</status>\n<status>{"hp":2}</status>';
  const blocks = extractStatusBlocks(text);
  assert.equal(blocks.length, 2);
  assert.deepEqual(parseStatusBlock(blocks[1]).data, { hp: 2 });
});

test('取最后一个可解析的 JSON 块', () => {
  const text = '<status>{坏掉的 JSON</status>\n<status>{"hp": 78, "mp": 30}</status>';
  const result = parseStatus(text);
  assert.equal(result.kind, 'json');
  assert.equal(result.source, 'block');
  assert.deepEqual(result.data, { hp: 78, mp: 30 });
});

test('容忍代码围栏与尾部逗号', () => {
  const text = '<status>\n```json\n{"hp": 78, "mp": 30,}\n```\n</status>';
  const result = parseStatus(text);
  assert.equal(result.kind, 'json');
  assert.equal(result.data.hp, 78);
  assert.equal(result.repaired, true);
});

test('解析 <status> 里的条目行', () => {
  const text = [
    '正文在这里。',
    '<status>',
    '姓名：莉丝婕｜旅店老板的女儿',
    '|想法：他应该没看出我藏了什么',
    '|当前形象：围裙还没解，袖口沾着面粉',
    '||指尖：还留着一点面粉的白',
    '|关系：62/100',
    '|短评：嘴上赶人，手上却把门留了一条缝。',
    '</status>',
  ].join('\n');

  const result = parseStatus(text);
  assert.equal(result.kind, 'lines');
  assert.equal(result.title, '莉丝婕');
  assert.equal(result.entries.length, 5);
  const fingertip = result.entries.find((entry) => entry.key === '指尖');
  assert.deepEqual(fingertip, { key: '指尖', value: '还留着一点面粉的白', depth: 2 });
});

test('没有标签时只在行首有竖线或字段名可识别时才认', () => {
  const text = [
    '她把杯子推过来，说：慢点喝。',
    '|想法：其实我想让他多坐一会儿',
    '|当前形象：站在柜台后面，围裙系得很紧',
  ].join('\n');

  const result = parseStatus(text);
  assert.equal(result.kind, 'lines');
  assert.equal(result.source, 'tail');
  assert.equal(result.entries.length, 2);
});

test('普通叙述里的冒号不会误判', () => {
  const text = '她抬起头说：今天打烊了。\n我回答：那我在门口等。';
  assert.equal(parseStatus(text), null);
});

test('单行键值对兜底', () => {
  const text = '夜深了。\nHP：78；MP：30；好感度：62';
  const kv = parseKeyValueTail(text);
  assert.deepEqual(kv, { HP: 78, MP: 30, 好感度: 62 });

  const lines = parseStatusLines(text, { strict: true });
  assert.equal(lines.entries.length, 3);
});

test('比例与百分比转数值', () => {
  assert.deepEqual(coerceScalar('78/100'), { value: 78, max: 100 });
  assert.deepEqual(coerceScalar('62%'), { value: 62, max: 100 });
  assert.equal(coerceScalar('78'), 78);
  assert.equal(coerceScalar('小雨'), '小雨');
});

test('一个状态块支持多个角色独立分段', () => {
  const text = [
    '<status>',
    '姓名：伊莉雅·月影｜祭司助理',
    '|想法：希望他平安回来',
    '|当前形象：黑金长裙，神情温柔',
    '||饰品：月牙吊坠',
    '姓名：黄霜焰｜冒险者',
    '|想法：必须尽快完成委托',
    '|当前形象：旅行装束，略显疲惫',
    '</status>',
  ].join('\\n');

  const sections = parseStatusCharacters(text);
  assert.equal(sections.length, 2);
  assert.equal(sections[0].title, '伊莉雅·月影');
  assert.equal(sections[0].entries.length, 3);
  assert.equal(sections[1].title, '黄霜焰');
  const parsed = parseStatus(text);
  assert.equal(parsed.kind, 'characters');
  assert.equal(parsed.characters.length, 2);
});

test('没有状态数据时返回 null', () => {
  assert.equal(parseStatus('只是一段普通的叙事。'), null);
  assert.equal(parseStatus(''), null);
});
