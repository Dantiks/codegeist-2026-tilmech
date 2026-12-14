// Lightweight, dependency-free language identification for Central Asian
// support tickets. Runs before the LLM so that (a) the panel can show a
// language badge instantly, (b) the LLM gets a hint, and (c) the app still
// labels tickets if the LLM call fails.

export const LANGUAGES = {
  ky: 'Kyrgyz',
  ru: 'Russian',
  uz: 'Uzbek',
  kk: 'Kazakh',
  tg: 'Tajik',
  en: 'English',
  und: 'Unknown',
};

// Letters that only (or almost only) appear in one language of the set.
const UNIQUE_LETTERS = {
  kk: ['ә', 'ұ', 'і', 'һ'],
  tg: ['ӣ', 'ӯ', 'ҷ'],
  uz: ['ў'],
};

// Letters shared by a subset of languages: each hit gives partial credit.
const SHARED_LETTERS = {
  'ң': ['ky', 'kk'],
  'ө': ['ky', 'kk'],
  'ү': ['ky', 'kk'],
  'ғ': ['kk', 'uz', 'tg'],
  'қ': ['kk', 'uz', 'tg'],
  'ҳ': ['uz', 'tg'],
};

// Letters a language does NOT use; seeing them lowers that language's score.
const ABSENT_LETTERS = {
  ky: ['ә', 'ұ', 'і', 'қ', 'ғ', 'һ', 'ҳ', 'ў', 'ӣ', 'ӯ', 'ҷ'],
  uz: ['ы', 'щ', 'ц'],
  tg: ['ы', 'щ', 'ц'],
  ru: ['ң', 'ө', 'ү', 'ә', 'ғ', 'қ', 'ұ', 'і', 'һ', 'ӣ', 'ӯ', 'ҷ', 'ҳ', 'ў'],
};

// Short, high-frequency function words and greetings.
const STOPWORDS = {
  ru: ['и', 'в', 'не', 'на', 'что', 'я', 'с', 'это', 'как', 'по', 'у', 'меня', 'мне', 'мой', 'моя', 'пожалуйста', 'здравствуйте', 'спасибо', 'уже', 'но', 'или', 'деньги', 'когда', 'почему', 'был', 'была', 'было', 'нет', 'можно', 'вы', 'вас'],
  ky: ['жана', 'менен', 'үчүн', 'эмес', 'бар', 'жок', 'мен', 'сиз', 'бул', 'эле', 'деп', 'болуп', 'кантип', 'салам', 'саламатсызбы', 'рахмат', 'керек', 'менин', 'сураныч', 'эмне', 'качан', 'дагы', 'бирок', 'акча', 'жатат', 'жатам', 'келген', 'алган', 'кылып', 'ооба'],
  kk: ['және', 'мен', 'үшін', 'емес', 'бар', 'жоқ', 'бұл', 'сіз', 'қалай', 'керек', 'сәлем', 'сәлеметсіз', 'рақмет', 'менің', 'өтінемін', 'не', 'қашан', 'бірақ', 'ақша', 'жатыр', 'келді', 'алды', 'иә'],
  uz: ['va', 'bilan', 'uchun', 'emas', 'bor', "yo'q", 'yoʻq', 'men', 'siz', 'bu', 'kerak', 'iltimos', 'rahmat', 'salom', 'assalomu', 'alaykum', 'qanday', 'mening', 'nima', 'qachon', 'lekin', 'pul', 'hali', 'ham', 'edi', 'ва', 'билан', 'учун', 'эмас', 'бор', 'йўқ', 'бу', 'керак', 'илтимос', 'раҳмат', 'ассалому', 'менинг', 'нима', 'қачон', 'лекин', 'пул'],
  tg: ['ва', 'бо', 'барои', 'нест', 'ҳаст', 'ман', 'шумо', 'ин', 'чӣ', 'лутфан', 'салом', 'ташаккур', 'кардам', 'кард', 'аст', 'мебошад', 'пул', 'аммо', 'кай', 'чаро', 'аз', 'дар', 'то', 'ҳам', 'мехоҳам'],
  en: ['the', 'and', 'is', 'to', 'my', 'please', 'hello', 'hi', 'not', 'i', 'you', 'with', 'for', 'it', 'was', 'have', 'can', 'this', 'thanks', 'money', 'account', 'when', 'why'],
};

// Russian words that do not occur in the other languages' lists; used to
// spot Russian code-switching inside a Kyrgyz/Kazakh/Uzbek/Tajik ticket.
const RUSSIAN_ONLY = new Set(['и', 'в', 'на', 'что', 'это', 'как', 'по', 'меня', 'мне', 'пожалуйста',
  'вы', 'вообще', 'или', 'нет', 'уже', 'но', 'деньги', 'почему', 'работает', 'работаете', 'можно', 'вас', 'а', 'просто', 'тоже', 'когда']);

const STOPWORD_SETS = Object.fromEntries(
  Object.entries(STOPWORDS).map(([k, v]) => [k, new Set(v)]),
);

const CYRILLIC = /[Ѐ-ӿ]/;
const LATIN = /[a-z]/;

// Normalise Uzbek apostrophe variants so oʻ/o'/o` all compare equal.
export function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'");
}

export function tokenize(text) {
  return normalise(text).match(/[\p{L}']+/gu) || [];
}

function countChars(text, chars) {
  let n = 0;
  for (const ch of text) if (chars.includes(ch)) n += 1;
  return n;
}

/**
 * Detect the language of a ticket.
 * @param {string} text
 * @returns {{code: string, name: string, script: 'cyrillic'|'latin'|'mixed'|'none', confidence: number, scores: Record<string, number>, secondary: string|null}}
 */
export function detectLanguage(text) {
  const t = normalise(text);
  const tokens = tokenize(t);
  let cyr = 0;
  let lat = 0;
  for (const ch of t) {
    if (CYRILLIC.test(ch)) cyr += 1;
    else if (LATIN.test(ch)) lat += 1;
  }
  const letters = cyr + lat;
  const script = letters === 0 ? 'none'
    : cyr / letters > 0.8 ? 'cyrillic'
      : lat / letters > 0.8 ? 'latin' : 'mixed';

  const scores = { ky: 0, ru: 0, uz: 0, kk: 0, tg: 0, en: 0 };
  if (tokens.length === 0) {
    return { code: 'und', name: LANGUAGES.und, script, confidence: 0, scores, secondary: null };
  }

  // 1. Function words (strongest general signal).
  for (const tok of tokens) {
    for (const [lang, set] of Object.entries(STOPWORD_SETS)) {
      if (set.has(tok)) scores[lang] += 1;
    }
  }

  // 2. Distinctive letters.
  for (const [lang, chars] of Object.entries(UNIQUE_LETTERS)) {
    scores[lang] += 2 * Math.min(countChars(t, chars), 5);
  }
  for (const [ch, langs] of Object.entries(SHARED_LETTERS)) {
    const n = Math.min(countChars(t, [ch]), 5);
    for (const lang of langs) scores[lang] += n / langs.length;
  }
  for (const [lang, chars] of Object.entries(ABSENT_LETTERS)) {
    scores[lang] -= 1.5 * Math.min(countChars(t, chars), 4);
  }

  // 3. Uzbek Latin orthography: o'/g' digraphs and 'q' are rare in English.
  if (lat > 0) {
    const uzLatin = (t.match(/[og]'/g) || []).length + (t.match(/q/g) || []).length * 0.5
      + (t.match(/\b\w+(lar|ni|ga|da|dan|ning)\b/g) || []).length * 0.5;
    scores.uz += Math.min(uzLatin, 6);
  }

  // 4. Script gating: Latin-script text cannot be ky/kk/tg/ru here.
  //    (Kazakh's Latin alphabet is rare in support tickets today.)
  if (script === 'latin') {
    scores.ky = 0; scores.kk = 0; scores.tg = 0; scores.ru = 0;
  } else if (script === 'cyrillic') {
    scores.en = 0;
  }

  const ranked = Object.entries(scores)
    .map(([k, v]) => [k, Math.max(0, v)])
    .sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0];
  const [second, secondScore] = ranked[1];
  const total = ranked.reduce((s, [, v]) => s + v, 0);

  if (bestScore < 1) {
    return { code: 'und', name: LANGUAGES.und, script, confidence: 0, scores, secondary: null };
  }
  const confidence = Math.round((bestScore / (total || 1)) * 100) / 100;
  let secondary = secondScore >= Math.max(2, bestScore * 0.5) ? second : null;
  if (best !== 'ru' && best !== 'en' && script !== 'latin') {
    const ruHits = tokens.filter((tok) => RUSSIAN_ONLY.has(tok)).length;
    if (ruHits >= 2) secondary = 'ru';
  }
  return { code: best, name: LANGUAGES[best], script, confidence, scores, secondary };
}
