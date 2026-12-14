import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguage, tokenize } from '../src/lib/langDetect.js';
import { SAMPLES } from './fixtures.js';

const cases = [
  ['ky', SAMPLES.ky], ['ru', SAMPLES.ru], ['uz', SAMPLES.uz], ['uz', SAMPLES.uzCyr],
  ['kk', SAMPLES.kk], ['tg', SAMPLES.tg], ['en', SAMPLES.en], ['ky', SAMPLES.kyRuMixed],
];

for (const [code, text] of cases) {
  test(`detects ${code}: ${text.slice(0, 30)}...`, () => {
    const r = detectLanguage(text);
    assert.equal(r.code, code, JSON.stringify(r.scores));
    assert.ok(r.confidence > 0 && r.confidence <= 1);
  });
}

test('mixed Kyrgyz/Russian reports Russian as secondary', () => {
  assert.equal(detectLanguage(SAMPLES.kyRuMixed).secondary, 'ru');
});

test('script detection', () => {
  assert.equal(detectLanguage(SAMPLES.uz).script, 'latin');
  assert.equal(detectLanguage(SAMPLES.ru).script, 'cyrillic');
});

test('empty / numeric input is undetermined', () => {
  assert.equal(detectLanguage('').code, 'und');
  assert.equal(detectLanguage('12345 !!!').code, 'und');
  assert.equal(detectLanguage(null).code, 'und');
});

test('tokenize normalises Uzbek apostrophes', () => {
  assert.deepEqual(tokenize('Yoʻq, Oʻzbekiston'), ["yo'q", "o'zbekiston"]);
});
