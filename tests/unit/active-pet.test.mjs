// The one pet every owner screen shows: a pet just added wins, then the pet on screen, then the saved choice,
// and the first pet only when none of those is still on the account.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { pickActivePet } = await import('../../mobile/src/activePet.ts').catch(async () => {
  // react-native cannot load under Node: use the pure rule's source with the storage imports removed.
  const fs = await import('node:fs');
  // Line endings as checked out (Windows checkouts use CRLF).
  const src = fs.readFileSync(new URL('../../mobile/src/activePet.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const fn = src.match(/export function pickActivePet[\s\S]*?\n}\n/)[0].replace('export ', '').replace(/: readonly \(string \| null \| undefined\)\[\]|: readonly string\[\]|: string(?= \{)/g, '');
  return { pickActivePet: new Function(`${fn}; return pickActivePet;`)() };
});

test('keeps the preferred, current or saved pet in that order', () => {
  const ids = ['a', 'b', 'c'];
  assert.equal(pickActivePet(ids, ['c', 'b', 'a']), 'c');
  assert.equal(pickActivePet(ids, [undefined, 'b', 'a']), 'b');
  assert.equal(pickActivePet(ids, [undefined, '', 'a']), 'a');
});
test('falls back to the first pet only when the chosen one is gone', () => {
  assert.equal(pickActivePet(['a', 'b'], ['gone', null]), 'a');
  assert.equal(pickActivePet([], ['a']), '');
});
