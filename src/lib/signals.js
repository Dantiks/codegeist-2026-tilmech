// Deterministic risk signals that do not depend on the LLM:
// urgency keywords, fraud patterns, abusive words and PII masking.
// The LLM result is merged with these so that an obvious fraud signal
// can never be "talked down" by a model answer.

import { normalise } from './langDetect.js';

// Stems are matched as substrings of the normalised text.
const URGENCY_STEMS = [
  // Russian
  'срочно', 'немедленно', 'не работает', 'заблокир', 'украли', 'списали', 'списание', 'взлом', 'верните',
  // Kyrgyz
  'шашылыш', 'тезирээк', 'иштебей', 'бөгөттөл', 'уурдап', 'чечип алышты', 'кайтарып бериңиз',
  // Kazakh
  'шұғыл', 'тез арада', 'істемейді', 'бұғатта',
  // Uzbek (Latin + Cyrillic)
  'shoshilinch', 'tezroq', 'ishlamayapti', 'bloklandi', 'bloklangan', "o'g'irla", 'шошилинч', 'ишламаяпти',
  // Tajik
  'фаврӣ', 'зудтар', 'кор намекунад', 'баста шуд',
  // English
  'urgent', 'asap', 'immediately', 'not working', 'blocked', 'stolen', 'hacked',
];

const FRAUD_STEMS = [
  'смс код', 'код из смс', 'sms код', 'sms-код', 'смс-код', 'cvv', 'cvc', 'пин-код', 'пин код',
  'sms kod', 'sms-kod', 'kodni ayting', 'kodni yuboring',
  'смс кодду', 'кодду айтып', 'кодду жибер',
  'мошенни', 'аферист', 'развод', 'scam', 'fraud', 'phishing', 'фишинг',
  'алдамчы', 'алаяқ', 'firibgar', 'фирибгар', 'қаллоб',
  'переведите на карту', 'send money', 'pul o\'tkazing',
];

// Deliberately short list of common insults; the LLM catches the rest.
const ABUSE_STEMS = [
  'идиот', 'дебил', 'тупые', 'тупой', 'дурак', 'урод', 'сволоч',
  'акмак', 'келесоо', 'шерменде',
  'ahmoq', 'axmoq', 'аҳмоқ', 'тентак',
  'ақымақ',
  'беақл',
  'idiot', 'stupid', 'morons',
];

function hits(text, stems) {
  const found = new Set();
  for (const s of stems) if (text.includes(s)) found.add(s);
  return [...found];
}

/** Luhn checksum, used to tell card numbers from order IDs. */
export function luhnValid(digits) {
  const d = String(digits).replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = d.length - 1; i >= 0; i -= 1) {
    let n = Number(d[i]);
    if (dbl) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

const CARD_RE = /\b(?:\d[ -]?){12,18}\d\b/g;
const PHONE_RE = /\+?\d[\d\s().-]{7,16}\d\b/g;

/**
 * Mask card numbers (Luhn-valid) and phone numbers before text leaves the
 * Jira site for the LLM. Returns the masked text and what was found.
 */
export function maskPII(text) {
  let cards = 0;
  let phones = 0;
  let out = String(text || '').replace(CARD_RE, (m) => {
    if (!luhnValid(m)) return m;
    cards += 1;
    const d = m.replace(/\D/g, '');
    return `[CARD ****${d.slice(-4)}]`;
  });
  out = out.replace(PHONE_RE, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length < 9 || d.length > 12) return m;
    phones += 1;
    return `[PHONE ***${d.slice(-2)}]`;
  });
  return { text: out, cards, phones };
}

/**
 * @param {string} text raw ticket text
 * @returns {{urgent: string[], fraud: string[], abuse: string[], cardNumbers: number, phones: number, urgency: 'low'|'medium'|'high'|'critical'}}
 */
export function scanSignals(text) {
  const t = normalise(text);
  const urgent = hits(t, URGENCY_STEMS);
  const fraud = hits(t, FRAUD_STEMS);
  const abuse = hits(t, ABUSE_STEMS);
  const { cards, phones } = maskPII(text);
  let urgency = 'low';
  if (urgent.length >= 1) urgency = 'medium';
  if (urgent.length >= 2 || fraud.length >= 1 || cards > 0) urgency = 'high';
  if (fraud.length >= 1 && (urgent.length >= 1 || cards > 0)) urgency = 'critical';
  return { urgent, fraud, abuse, cardNumbers: cards, phones, urgency };
}
