import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parsedToCharacterStates,
  mergeCharacterStates,
  diffCharacterStates,
  hasCharacterContent,
} from '../src/character-model.js';

test('解析多角色时每个角色形成独立档案', () => {
  const states = parsedToCharacterStates({
    kind: 'characters',
    characters: [
      { title: '伊莉雅', entries: [{ key: '想法', value: '担心', depth: 0 }] },
      { title: '霜焰', entries: [{ key: '想法', value: '赶路', depth: 0 }] },
    ],
  }, { source: 'block', messageIndex: 4, at: 1 });
  assert.equal(states.length, 2);
  assert.equal(states[0].rows[0].value, '担心');
  assert.equal(states[1].rows[0].value, '赶路');
  assert.equal(hasCharacterContent(states), true);
});

test('增量更新只修改对应角色并保留未变化条目', () => {
  const previous = parsedToCharacterStates({
    kind: 'characters',
    characters: [
      { title: '伊莉雅', entries: [
        { key: '想法', value: '担心', depth: 0 },
        { key: '当前形象', value: '黑金长裙', depth: 0 },
      ] },
      { title: '霜焰', entries: [{ key: '想法', value: '赶路', depth: 0 }] },
    ],
  });
  const next = parsedToCharacterStates({
    kind: 'characters',
    characters: [
      { title: '伊莉雅', entries: [{ key: '想法', value: '安心了一些', depth: 0 }] },
    ],
  });
  const merged = mergeCharacterStates(previous, next);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].rows.find((row) => row.key === '想法').value, '安心了一些');
  assert.equal(merged[0].rows.find((row) => row.key === '当前形象').value, '黑金长裙');
  assert.equal(merged[1].rows[0].value, '赶路');
  assert.equal(diffCharacterStates(previous, merged)[0].changes.length, 1);
});
