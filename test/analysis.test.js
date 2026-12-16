import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJson, responseText, normaliseAnalysis, mergeAnalysis, heuristicAnalysis, labelsFor, analysisToAdf, isUsableReply,
} from '../src/lib/analysis.js';
import { detectLanguage } from '../src/lib/langDetect.js';
import { scanSignals } from '../src/lib/signals.js';
import { adfToText, textToAdf, cleanText } from '../src/lib/adf.js';
import { SAMPLES } from './fixtures.js';

const MODEL_OUTPUT = 'Here you go:\n```json\n' + JSON.stringify({
  language: { code: 'ky', name: 'Kyrgyz', script: 'cyrillic', confidence: 0.93 },
  summary_en: 'Customer sent 5000 som to a friend; money left the card but did not arrive.',
  translation_en: 'Hello! Yesterday evening I transferred 5000 som ... {braces} "quotes"',
  category: 'payment_failure',
  urgency: 'HIGH',
  urgency_reason: 'Money missing',
  flags: { abusive: false, fraud_risk: false, pii_present: false, notes: '' },
  suggested_reply: { language: 'ky', text: 'Саламатсызбы! Кайрылганыңыз үчүн рахмат.' },
  suggested_reply_en: 'Hello! Thank you for contacting us.',
}) + '\n```';

test('extractJson handles fences, prose and braces inside strings', () => {
  const o = extractJson(MODEL_OUTPUT);
  assert.equal(o.language.code, 'ky');
  assert.match(o.translation_en, /\{braces\}/);
});

test('extractJson throws on garbage', () => {
  assert.throws(() => extractJson('no json here'));
  assert.throws(() => extractJson('{"a": 1'));
});

test('responseText reads string and part-array content', () => {
  assert.equal(responseText({ choices: [{ message: { content: 'x' } }] }), 'x');
  assert.equal(responseText({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] }), 'ab');
  assert.equal(responseText(null), '');
});

test('normaliseAnalysis validates enums and clamps values', () => {
  const a = normaliseAnalysis(extractJson(MODEL_OUTPUT));
  assert.equal(a.urgency, 'high');
  assert.equal(a.category, 'payment_failure');
  assert.equal(a.reply.language, 'ky');
  const bad = normaliseAnalysis({ language: { code: 'xx', confidence: 7 }, category: 'weird', urgency: 'meh' });
  assert.equal(bad.language.code, 'und');
  assert.equal(bad.language.confidence, 1);
  assert.equal(bad.category, 'other');
  assert.equal(bad.urgency, 'medium');
});

test('heuristics can raise but never lower risk', () => {
  const llm = normaliseAnalysis({ language: { code: 'ru', confidence: 0.9 }, category: 'other', urgency: 'low', flags: {} });
  const merged = mergeAnalysis(llm, detectLanguage(SAMPLES.ru), scanSignals(SAMPLES.ru));
  assert.equal(merged.urgency, 'critical');
  assert.equal(merged.flags.fraudRisk, true);
  assert.equal(merged.flags.piiPresent, true);
  assert.equal(merged.category, 'fraud_report');

  const llmHigh = normaliseAnalysis({ language: { code: 'en' }, urgency: 'critical', flags: { abusive: true } });
  const m2 = mergeAnalysis(llmHigh, detectLanguage(SAMPLES.en), scanSignals(SAMPLES.en));
  assert.equal(m2.urgency, 'critical');
  assert.equal(m2.flags.abusive, true);
});

test('heuristic-only fallback still labels the ticket', () => {
  const a = heuristicAnalysis(detectLanguage(SAMPLES.ky), scanSignals(SAMPLES.ky), 'timeout');
  assert.equal(a.degraded, true);
  assert.equal(a.language.code, 'ky');
  assert.equal(a.urgency, 'medium');
  assert.deepEqual(labelsFor(a), ['tilmech-lang-ky', 'tilmech-urgency-medium', 'tilmech-cat-other']);
});

test('analysisToAdf produces a valid-looking ADF doc', () => {
  const doc = analysisToAdf(normaliseAnalysis(extractJson(MODEL_OUTPUT)));
  assert.equal(doc.type, 'doc');
  const txt = adfToText(doc);
  assert.match(txt, /Language: Kyrgyz \(93%\)/);
  assert.match(txt, /Suggested reply \(Kyrgyz\)/);
});

test('ADF round trip', () => {
  const adf = textToAdf('Line one\nLine two\n\nSecond paragraph');
  assert.equal(adf.content.length, 2);
  assert.equal(cleanText(adfToText(adf)), 'Line one\nLine two\nSecond paragraph');
  const jiraDesc = { type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'item' }] }] }] }] };
  assert.equal(cleanText(adfToText(jiraDesc)), '- item');
});

test('isUsableReply rejects stubs and accepts real replies', () => {
  assert.equal(isUsableReply('placeholder'), false);
  assert.equal(isUsableReply(''), false);
  assert.equal(isUsableReply('...'), false);
  assert.equal(isUsableReply('reply to the customer'), false);
  assert.equal(isUsableReply('Здравствуйте! Мы передали ваше обращение в службу безопасности.'), true);
  assert.equal(isUsableReply('Саламатсызбы! Сиздин кайрылууңуз кабыл алынды, жакында жооп беребиз.'), true);
});
