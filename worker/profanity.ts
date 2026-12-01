// A small, deliberately modest profanity mask for chat messages and names (Vietnamese and English).
// Matches whole words only, case-insensitively; each match is replaced with "***".
// Vietnamese words are listed with their diacritics: written without them, most collide with harmless
// everyday words (e.g. "lon", "dit"), so only a few unambiguous unaccented abbreviations are included.

const VIETNAMESE = [
  'địt', 'đụ', 'đéo', 'lồn', 'cặc', 'buồi', 'đĩ', 'đ.m', 'đcm', 'dcm', 'đmm', 'dmm', 'đkm', 'dkm',
  'vcl', 'vkl', 'vãi lồn', 'clgt', 'cmm', 'cmnr', 'đậu má', 'địt mẹ', 'đụ má', 'thằng chó', 'óc chó', 'dm', 'đm',
]

// English stems: any word starting with one of these is masked (fuck, fucking, fucker...)
const ENGLISH_STEMS = ['fuck', 'motherfuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard']
const ENGLISH_WORDS = ['dick', 'dickhead', 'wtf', 'stfu', 'cock', 'pussy']

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// a word boundary that understands Vietnamese letters (\b only knows ASCII)
const BEFORE = '(?<![\\p{L}\\p{N}])'
const AFTER = '(?![\\p{L}\\p{N}])'

const PATTERN = new RegExp(
  BEFORE +
    '(?:' +
    [
      ...[...VIETNAMESE, ...ENGLISH_WORDS].sort((a, b) => b.length - a.length).map(escape),
      ...ENGLISH_STEMS.map((s) => escape(s) + '\\p{L}*'),
    ].join('|') +
    ')' +
    AFTER,
  'giu',
)

/** Replaces listed words with "***". */
export function maskProfanity(text: string): string {
  return text.normalize('NFC').replace(PATTERN, '***')
}
