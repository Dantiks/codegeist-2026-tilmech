import { test } from 'node:test';
import assert from 'node:assert/strict';
import { luhnValid, maskPII, scanSignals } from '../src/lib/signals.js';
import { SAMPLES } from './fixtures.js';

test('luhn', () => {
  assert.equal(luhnValid('4111 1111 1111 1111'), true);
  assert.equal(luhnValid('4111 1111 1111 1112'), false);
  assert.equal(luhnValid('58231'), false);
});

test('masks card numbers but keeps order numbers', () => {
  const r = maskPII('Карта 4111 1111 1111 1111, заказ 58231');
  assert.equal(r.cards, 1);
  assert.match(r.text, /\[CARD \*\*\*\*1111\]/);
  assert.match(r.text, /58231/);
  assert.doesNotMatch(r.text, /4111 1111/);
});

test('masks Kyrgyz phone numbers', () => {
  const r = maskPII('Мой номер +996 555 123 456');
  assert.equal(r.phones, 1);
  assert.doesNotMatch(r.text, /555 123/);
});

test('Russian SMS-code fraud ticket is critical', () => {
  const s = scanSignals(SAMPLES.ru);
  assert.ok(s.fraud.includes('код из смс'));
  assert.equal(s.cardNumbers, 1);
  assert.equal(s.urgency, 'critical');
});

test('Kyrgyz urgency keyword', () => {
  const s = scanSignals(SAMPLES.ky);
  assert.ok(s.urgent.includes('тезирээк'));
  assert.equal(s.urgency, 'medium');
});

test('abuse detection in mixed ky/ru ticket', () => {
  assert.ok(scanSignals(SAMPLES.kyRuMixed).abuse.includes('келесоо'));
});

test('calm English ticket is low urgency with no flags', () => {
  const s = scanSignals(SAMPLES.en);
  assert.equal(s.urgency, 'low');
  assert.equal(s.fraud.length + s.abuse.length, 0);
});
