// Small text utilities for the dialogue engine. Speech-to-text output is lowercase, unpunctuated and spells
// numbers in words, so everything here is tolerant of that.

// Full stops are kept only inside numbers ("4.95"), so "offline." and "morning." match "offline" and "morning".
export const normalize = (value: string) =>
  ` ${value.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9':$.\s-]/g, ' ')
    .replace(/(\d)\.(?=\d)/g, '$1\u0000').replace(/\./g, ' ').replace(/\u0000/g, '.')
    .replace(/\s+/g, ' ').trim()} `

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
}
const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

// "five one oh two seven" -> "5 1 0 2 7", "twenty one" -> "21", "double five" -> "5 5". Only number words change.
export const wordsToDigits = (value: string) => {
  const words = value.split(/\s+/)
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const word = words[i].replace(/[^a-z']/g, '')
    if (word === 'double' && UNITS[words[i + 1]] !== undefined) { out.push(String(UNITS[words[i + 1]]), String(UNITS[words[i + 1]])); i++; continue }
    if (word === 'o' && !(UNITS[words[i - 1]] !== undefined || UNITS[words[i + 1]] !== undefined)) { out.push(words[i]); continue }
    if (word === 'oh' && !(UNITS[words[i - 1]] !== undefined || UNITS[words[i + 1]] !== undefined || TENS[words[i - 1]] !== undefined)) { out.push(words[i]); continue }
    if (UNITS[word] !== undefined) { out.push(String(UNITS[word])); continue }
    if (TEENS[word] !== undefined) { out.push(String(TEENS[word])); continue }
    if (TENS[word] !== undefined) {
      const next = words[i + 1]?.replace(/[^a-z]/g, '')
      if (next && UNITS[next] !== undefined && UNITS[next] > 0) { out.push(String(TENS[word] + UNITS[next])); i++ } else out.push(String(TENS[word]))
      continue
    }
    if (word === 'hundred' && out.length && /^\d$/.test(out[out.length - 1])) { out[out.length - 1] = String(Number(out[out.length - 1]) * 100); continue }
    out.push(words[i])
  }
  return out.join(' ')
}

// Digit runs a caller may say with pauses: "5 1 0 2 7", "51-027", "510 27".
export const digitRuns = (value: string) => {
  const converted = wordsToDigits(value.toLowerCase())
  const runs = converted.match(/\d[\d\s-]*\d|\d/g) ?? []
  return runs.map(run => run.replace(/[\s-]/g, '')).filter(Boolean)
}

export const STOPWORDS = new Set(('a an and are as at be but by can could do does for from had has have hello hi how i i\'d i\'m ' +
  'if in is it it\'s its just like me my need of on or our please so that the their them then there they this to ' +
  'um uh want was we what when where which who will with would you your yes yeah okay ok sure hey thanks thank ' +
  'get got any some about also am im id dont don\'t know tell much many there\'s whats what\'s can\'t').split(' '))

const stem = (word: string) => word.replace(/'s$/, '').replace(/(ing|ed|es|s)$/, '') || word

export const tokens = (value: string) =>
  normalize(value).trim().split(' ').filter(word => word.length > 1 && !STOPWORDS.has(word)).map(stem)

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const phraseCache = new Map<string, RegExp>()
// Whole-word phrase match that tolerates simple inflections: "crash" matches "crashing", "book" matches "booked".
export const containsPhrase = (haystack: string, phrase: string) => {
  const target = normalize(phrase).trim()
  if (!target) return false
  let pattern = phraseCache.get(target)
  if (!pattern) {
    pattern = new RegExp(`\\s${escape(target)}(?:s|es|ed|d|ing|ning|ping)?\\s`)
    phraseCache.set(target, pattern)
  }
  return pattern.test(haystack)
}

export const titleCase = (value: string) =>
  value.split(/\s+/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join(' ')
