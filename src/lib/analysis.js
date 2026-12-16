// Parsing, validation and merging of the LLM answer with deterministic
// signals. Everything here is pure and unit-tested.

import { LANGUAGES } from './langDetect.js';
import { CATEGORIES, URGENCIES } from './prompt.js';
import { labelledAdf } from './adf.js';

/** Extract the first balanced JSON object from model output. */
export function extractJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw || '').replace(/```(?:json)?/gi, '');
  const start = s.indexOf('{');
  if (start < 0) throw new Error('No JSON object in model output');
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i += 1) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return JSON.parse(s.slice(start, i + 1));
    }
  }
  throw new Error('Unterminated JSON object in model output');
}

/** Pull the text out of an @forge/llm chat() response. */
export function responseText(resp) {
  const content = resp?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((p) => p?.text || '').join('');
  return '';
}

const oneOf = (v, allowed, fallback) => {
  const s = String(v || '').toLowerCase().trim();
  return allowed.includes(s) ? s : fallback;
};
const str = (v, max = 4000) => (v == null ? '' : String(v).slice(0, max));
const bool = (v) => v === true || v === 'true';
const clamp01 = (n) => {
  const x = Number(n);
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
};

/** Validate and normalise a parsed LLM object into the Analysis shape. */
export function normaliseAnalysis(obj) {
  const lang = obj?.language || {};
  const code = oneOf(lang.code, Object.keys(LANGUAGES), 'und');
  const replyLang = oneOf(obj?.suggested_reply?.language, Object.keys(LANGUAGES), code);
  return {
    language: {
      code,
      name: LANGUAGES[code] || str(lang.name, 40) || 'Unknown',
      script: oneOf(lang.script, ['cyrillic', 'latin', 'mixed'], 'mixed'),
      confidence: clamp01(lang.confidence),
    },
    summaryEn: str(obj?.summary_en, 600),
    translationEn: str(obj?.translation_en),
    category: oneOf(obj?.category, CATEGORIES, 'other'),
    urgency: oneOf(obj?.urgency, URGENCIES, 'medium'),
    urgencyReason: str(obj?.urgency_reason, 300),
    flags: {
      abusive: bool(obj?.flags?.abusive),
      fraudRisk: bool(obj?.flags?.fraud_risk),
      piiPresent: bool(obj?.flags?.pii_present),
      notes: str(obj?.flags?.notes, 400),
    },
    reply: { language: replyLang, text: str(obj?.suggested_reply?.text) },
    replyEn: str(obj?.suggested_reply_en),
  };
}

const rank = (u) => URGENCIES.indexOf(u);
export const maxUrgency = (a, b) => (rank(a) >= rank(b) ? a : b);

/**
 * Merge model output with heuristics. Heuristics can only raise risk,
 * never lower it.
 */
export function mergeAnalysis(llm, detected, signals) {
  const out = structuredClone(llm);
  if (out.language.code === 'und' && detected?.code && detected.code !== 'und') {
    out.language = { code: detected.code, name: detected.name, script: detected.script, confidence: detected.confidence };
  }
  out.urgency = maxUrgency(out.urgency, signals?.urgency || 'low');
  if (signals?.fraud?.length || signals?.cardNumbers) out.flags.fraudRisk = true;
  if (signals?.abuse?.length) out.flags.abusive = true;
  if (signals?.cardNumbers || signals?.phones) out.flags.piiPresent = true;
  if (out.flags.fraudRisk && out.category === 'other') out.category = 'fraud_report';
  out.heuristics = {
    detectedLanguage: detected?.code || 'und',
    secondaryLanguage: detected?.secondary || null,
    keywords: [...(signals?.urgent || []), ...(signals?.fraud || []), ...(signals?.abuse || [])],
  };
  return out;
}

/** Analysis built from heuristics only, used when the LLM is unavailable. */
export function heuristicAnalysis(detected, signals, reason = 'LLM unavailable') {
  const base = normaliseAnalysis({
    language: { code: detected.code, script: detected.script, confidence: detected.confidence },
    category: 'other',
    urgency: 'low',
    urgency_reason: `Keyword heuristics only (${reason}).`,
    flags: {},
  });
  const merged = mergeAnalysis(base, detected, signals);
  merged.degraded = true;
  return merged;
}

/** Jira labels for queue filtering, e.g. tilmech-lang-ky, tilmech-urgency-high. */
export function labelsFor(a) {
  const labels = [`tilmech-lang-${a.language.code}`, `tilmech-urgency-${a.urgency}`, `tilmech-cat-${a.category}`];
  if (a.flags.fraudRisk) labels.push('tilmech-fraud-risk');
  if (a.flags.abusive) labels.push('tilmech-abusive');
  return labels.map((l) => l.replace(/[^a-z0-9_-]/gi, '_'));
}

/** Internal note (ADF) for the agent. */
export function analysisToAdf(a) {
  const flags = [
    a.flags.fraudRisk && 'FRAUD RISK',
    a.flags.abusive && 'ABUSIVE LANGUAGE',
    a.flags.piiPresent && 'CONTAINS PERSONAL DATA',
  ].filter(Boolean).join(', ') || 'none';
  return labelledAdf('Tilmech triage (AI-generated, please review)', [
    ['Language', `${a.language.name} (${Math.round(a.language.confidence * 100)}%)`],
    ['Urgency', `${a.urgency}${a.urgencyReason ? ` - ${a.urgencyReason}` : ''}`],
    ['Category', a.category],
    ['Flags', a.flags.notes ? `${flags} - ${a.flags.notes}` : flags],
    ['Summary (EN)', a.summaryEn],
    ['Translation (EN)', a.translationEn],
    [`Suggested reply (${LANGUAGES[a.reply.language] || a.reply.language})`, a.reply.text],
    ['Reply back-translation (EN)', a.replyEn],
  ]);
}

/** A drafted reply is usable only if it is real text, not a stub such as "placeholder" or "...". */
export function isUsableReply(text) {
  const t = String(text || '').trim();
  if (t.length < 20) return false;
  if (/^(placeholder|todo|tbd|n\/a|reply to the customer|\.{3,}|…)$/i.test(t)) return false;
  return (t.match(/\p{L}/gu) || []).length >= 10;
}
