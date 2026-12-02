// Arabic normalisation for search: strip diacritics and Quranic marks,
// unify alef forms (ٱ أ إ آ → ا) and a few letter variants.

// Harakat, tanween, shadda, sukun, small high/low marks, superscript alef,
// Quranic annotation signs, tatweel.
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭـ]/g;
const ALEFS = /[ٱأإآٲٳ]/g; // ٱ أ إ آ ٲ ٳ

export function normalizeArabic(s: string): string {
  return s
    .replace(MARKS, '')
    .replace(ALEFS, 'ا')
    .replace(/ى/g, 'ي') // ى → ي
    .replace(/ی/g, 'ي') // Farsi yeh → ي
    .replace(/ہ/g, 'ه')
    .replace(/[ۥۦ]/g, '') // small waw / yeh
    .replace(/\s+/g, ' ')
    .trim();
}

/** Uthmani script often writes the long ā without an alef (ٱلرَّحْمَـٰن),
 * while people type it with one (الرحمان / السماوات). Matching on an
 * alef-less skeleton makes both spellings find each other. */
export function alefSkeleton(normalized: string): string {
  return normalized.replace(/ا/g, '');
}

export function hasArabic(s: string): boolean {
  return /[؀-ۿ]/.test(s);
}
