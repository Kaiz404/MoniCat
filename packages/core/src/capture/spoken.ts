const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const MAJOR = new Set([
  'rm', 'myr', 'ringgit', 'ringgits', '$', 'usd', 'sgd', 'aud', 'cad', 'dollar', 'dollars', 'buck', 'bucks',
  '€', 'eur', 'euro', 'euros', '£', 'gbp', 'quid', 'pound', 'pounds', '¥', 'jpy', 'yen', 'cny', 'yuan', '₹', 'inr',
  'rupee', 'rupees', 'rupiah', 'baht', 'peso', 'pesos', 'dirham', 'dirhams', 'franc', 'francs', 'won', 'dong',
]);
const MINOR = new Set(['sen', 'cent', 'cents', 'pence', 'paise']);
const POINT = new Set(['point', 'dot']);
const GLUE = new Set(['a', 'and', 'hundred', 'thousand']);

const INTEGER = /^\d+(?:,\d{3})*$/;
const DECIMAL = /^\d+(?:,\d{3})*[.:]\d{1,2}$/;
const TOKEN = /rm(?=\d)|[$€£¥₹]|[a-z]+|\d+(?:,\d{3})*(?:[.:]\d+)?/gi;
const LONGEST_SPAN = 8;

type Token = { word: string; start: number; end: number };

function isAmountWord(word: string): boolean {
  return (
    word in ONES ||
    word in TENS ||
    GLUE.has(word) ||
    MAJOR.has(word) ||
    MINOR.has(word) ||
    POINT.has(word) ||
    INTEGER.test(word) ||
    DECIMAL.test(word)
  );
}

function integer(words: readonly string[]): number | null {
  if (words.length === 1 && INTEGER.test(words[0]!)) return Number(words[0]!.replace(/,/g, ''));
  if (words.length === 0) return null;
  let total = 0;
  let current = 0;
  let last: 'start' | 'ones' | 'tens' | 'a' | 'scale' | 'and' = 'start';
  for (const word of words) {
    if (word in ONES) {
      const value = ONES[word]!;
      const afterTens = last === 'tens' && value > 0 && value < 10;
      if (!(last === 'start' || last === 'scale' || last === 'and' || afterTens)) return null;
      current += value;
      last = 'ones';
    } else if (word in TENS) {
      if (!(last === 'start' || last === 'scale' || last === 'and')) return null;
      current += TENS[word]!;
      last = 'tens';
    } else if (word === 'a') {
      if (last !== 'start') return null;
      current = 1;
      last = 'a';
    } else if (word === 'hundred') {
      if (!(last === 'ones' || last === 'tens' || last === 'a') || current >= 100) return null;
      current *= 100;
      last = 'scale';
    } else if (word === 'thousand') {
      if (last === 'start' || last === 'and' || total > 0 || current === 0) return null;
      total = current * 1000;
      current = 0;
      last = 'scale';
    } else if (word === 'and') {
      if (last !== 'scale') return null;
      last = 'and';
    } else {
      return null;
    }
  }
  return last === 'a' || last === 'and' ? null : total + current;
}

/** Every amount in minor units a run of words can mean: "nine eighty" is 9.80, "one twenty" 1.20 or 120. */
function readings(words: readonly string[]): number[] {
  if (words.length > 1 && MAJOR.has(words[0]!)) return readings(words.slice(1));
  const major = words.findIndex((word) => MAJOR.has(word));
  if (major === 0) return [];
  if (major > 0) {
    const whole = integer(words.slice(0, major));
    let rest = words.slice(major + 1);
    if (rest[0] === 'and') rest = rest.slice(1);
    if (rest.length > 0 && MINOR.has(rest[rest.length - 1]!)) rest = rest.slice(0, -1);
    if (whole === null) return [];
    if (rest.length === 0) return [whole * 100];
    const cents = integer(rest);
    return cents !== null && cents < 100 ? [whole * 100 + cents] : [];
  }
  if (MINOR.has(words[words.length - 1]!)) {
    const cents = integer(words.slice(0, -1));
    return cents !== null && cents < 100 ? [cents] : [];
  }
  const point = words.findIndex((word) => POINT.has(word));
  if (point >= 0) {
    const whole = integer(words.slice(0, point));
    const digits = words.slice(point + 1).map((word) => integer([word]));
    if (whole === null || digits.length === 0 || digits.length > 2) return [];
    if (digits.some((digit) => digit === null || digit > 9)) return [];
    const [tenths = 0, hundredths = 0] = digits as number[];
    return [whole * 100 + tenths * 10 + hundredths];
  }
  const out: number[] = [];
  if (words.length === 1 && DECIMAL.test(words[0]!)) {
    const [whole = '', fraction = ''] = words[0]!.replace(/,/g, '').split(/[.:]/);
    out.push(Number(whole) * 100 + Number(fraction.padEnd(2, '0')));
  }
  const whole = integer(words);
  if (whole !== null) {
    out.push(whole * 100);
    // Speech often drops the point: "980" for nine eighty.
    if (words.length === 1 && whole >= 100 && whole < 10_000) out.push(whole);
  }
  for (let split = 1; split < words.length; split++) {
    const before = integer(words.slice(0, split));
    const after = integer(words.slice(split));
    if (before === null || after === null || after < 10 || after > 99) continue;
    out.push(before * 100 + after);
    if (before > 0 && before < 10) out.push((before * 100 + after) * 100);
  }
  return out;
}

function tokenize(transcript: string): Token[] {
  return [...transcript.matchAll(TOKEN)].map((match) => ({
    word: match[0].toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export function spokenAmount(transcript: string, amountMinor: number): string | null {
  const tokens = tokenize(transcript);
  let best: { from: number; to: number } | null = null;
  for (let from = 0; from < tokens.length; from++) {
    if (!isAmountWord(tokens[from]!.word) || tokens[from]!.word === 'and') continue;
    for (let to = from + 1; to <= Math.min(tokens.length, from + LONGEST_SPAN); to++) {
      if (!isAmountWord(tokens[to - 1]!.word)) break;
      if (best && to - from <= best.to - best.from) continue;
      const words = tokens.slice(from, to).map((token) => token.word);
      if (readings(words).includes(amountMinor)) best = { from, to };
    }
  }
  return best ? transcript.slice(tokens[best.from]!.start, tokens[best.to - 1]!.end) : null;
}

/**
 * The money a sentence names, in minor units: the largest number said beside a currency word, so "2 kopi
 * for 8 ringgit" is 8.00. Null when no number has one, because a bare number can be a count or a time.
 */
export function spokenMoney(transcript: string): number | null {
  const words = tokenize(transcript).map((token) => token.word);
  let best: number | null = null;
  for (let from = 0; from < words.length; ) {
    let next = from + 1;
    for (let to = Math.min(words.length, from + LONGEST_SPAN); to > from; to--) {
      const span = words.slice(from, to);
      if (!span.every(isAmountWord) || !span.some((word) => MAJOR.has(word) || MINOR.has(word))) continue;
      const amount = readings(span)[0];
      if (!amount) continue;
      best = Math.max(best ?? 0, amount);
      next = to;
      break;
    }
    from = next;
  }
  return best;
}

const MONEY_IN =
  /\b(?:received|receive|earned|got paid|paid me|pays me|gave me|sent me|refund(?:ed)?|salary|payday|bonus|gaji|added|deposited|topped up|top up|put)\b/i;
const MONEY_OUT = /\b(?:spent|bought|pay|paid(?! me\b)|cost|costs)\b/i;

/** Whether the words say money arrived. "Got paid" is money in, "paid" is not. */
export function saysMoneyIn(transcript: string): boolean {
  return MONEY_IN.test(transcript) && (!MONEY_OUT.test(transcript) || /\bgot paid\b/i.test(transcript));
}

const NEW_MONEY = /\b(?:added|add|received|got|earned|given|gave me|found)\b/i;
const OWN_MOVE = /\b(?:from|transfer(?:red)?|moved?|shifted|top(?:ped)? up|reload(?:ed)?|deposit(?:ed)?|withdrew|withdraw|took|atm)\b/i;

/** "Added 48 in cash" names no wallet it came out of, so it is new money and not a transfer. */
export function saysNewMoney(transcript: string): boolean {
  return NEW_MONEY.test(transcript) && !OWN_MOVE.test(transcript);
}

const NOT_AN_ENTRY = /\?|\b(?:budget|remind|cancel|how much|how many|next (?:week|month|year)|tomorrow)\b/i;

/** Questions, reminders and plans name amounts too, but nothing was paid. */
export function saysNoEntry(transcript: string): boolean {
  return NOT_AN_ENTRY.test(transcript);
}

const FILLER = /(^|[\s,])(?:u+m+|u+h+|erm+|h+m+)\b[,.]*(?=\s|$)/gi;

/** The transcript without "um" and "uh". */
export function tidySpeech(transcript: string): string {
  const text = transcript.replace(FILLER, '$1').replace(/\s+/g, ' ').replace(/^[\s,]+/, '').trim();
  return text === transcript.trim() ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

const HINTS: readonly (readonly [hint: string, words: RegExp])[] = [
  ['coffee', /\b(?:coffee|latte|cappuccino|espresso|kopi|bubble tea|boba)\b/i],
  ['groceries', /\b(?:groceries|grocery|supermarket)\b/i],
  ['food', /\b(?:food|breakfast|brunch|lunch|dinner|supper|meal|snacks?|makan|nasi|mee|roti|teh)\b/i],
  ['fuel', /\b(?:petrol|fuel|gasoline|diesel)\b/i],
  ['transport', /\b(?:parking|taxi|cab|uber|bus|train|toll|tolls)\b/i],
  ['rent', /\brent\b/i],
  ['utilities', /\b(?:electricity|electric bill|water bill|internet|wifi|phone bill)\b/i],
  ['gym', /\bgym\b/i],
  ['health', /\b(?:doctor|clinic|medicine|dentist|pharmacy)\b/i],
  ['entertainment', /\b(?:movie|movies|cinema|concert)\b/i],
  ['shopping', /\b(?:clothes|shoes|shirt|shopping)\b/i],
  ['gift', /\bgifts?\b/i],
  ['salary', /\b(?:salary|payday|gaji)\b/i],
];

/** An everyday word that gives the category away, in the reader's own hint vocabulary. */
export function spokenCategoryHint(transcript: string): string | null {
  return HINTS.find(([, words]) => words.test(transcript))?.[0] ?? null;
}
