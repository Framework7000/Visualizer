// Turns a step into a sentence a teacher would say out loud.
// The recorded voice is looked up by this text, so after changing a rule here
// the recordings have to be made again (see tools/voice).
import { Frame } from '../lang/types'

const SAY: Record<string, string> = {
  fib: 'fib', gcd: 'G C D', len: 'length', str: 'string', num: 'num', bfs: 'B F S', dfs: 'D F S', a: 'A', A: 'A', idx: 'index', ch: 'C H',
}
// is_prime -> is prime, smallestNum -> smallest num, ds2 -> ds 2
export const sayName = (n: string) =>
  n.replace(/^_+|_+$/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/([A-Za-z])(\d)/g, '$1 $2').split(' ').map((w) => SAY[w] ?? w).join(' ')

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
export function sayNumber(text: string): string {
  if (text.startsWith('-')) return `minus ${sayNumber(text.slice(1))}`
  const [whole, part] = text.split('.')
  const n = Number(whole)
  let s: string
  if (n < 20) s = ONES[n]
  else if (n < 100) s = TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  else if (n < 1000) s = `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${sayNumber(String(n % 100))}` : ''}`
  else if (n < 1e6) s = `${sayNumber(String(Math.floor(n / 1000)))} thousand${n % 1000 ? ` ${sayNumber(String(n % 1000))}` : ''}`
  else return 'a very big number'
  if (part && /[1-9]/.test(part)) s += ` point ${[...part.slice(0, 2)].map((d) => ONES[Number(d)]).join(' ')}`
  return s
}

const OPS: [RegExp, string][] = [
  [/\s*(?:==)\s*/g, ' equal to '], [/\s*!=\s*/g, ' different from '], [/\s*>=\s*/g, ' at least '], [/\s*<=\s*/g, ' at most '],
  [/\s*>>\s*/g, ' shifted right by '], [/\s*<<\s*/g, ' shifted left by '], [/\s*>\s*/g, ' more than '], [/\s*<\s*/g, ' less than '],
  [/\s*\*\*\s*/g, ' to the power of '], [/\s*\/\/\s*/g, ' divided by '], [/\s+\/\s+/g, ' divided by '], [/\s*\*\s*/g, ' times '], [/\s+%\s+/g, ' modulo '], [/\s*\+\s*/g, ' plus '], [/\s+-\s+/g, ' minus '],
  [/\s*&&\s*/g, ' and '], [/\s*\|\|\s*/g, ' or '], [/!(?=\w)/g, 'not '], [/\s+&\s+/g, ' and '], [/\s+\|\s+/g, ' or '], [/\s+\^\s+/g, ' x or '],
]

// Says a value or a small sum. Null when it would only be noise to hear.
function words(code: string): string | null {
  let s = code.trim()
  if (s === '""' || s === "''") return 'empty text'
  if (/^\[\s*\]$/.test(s)) return 'an empty list'
  if (/^\{\s*\}$/.test(s)) return 'an empty dictionary'
  if (/^\[\s*\[/.test(s)) return 'a grid'
  if (/^\[/.test(s) && /\]$/.test(s) && !/\]\s*[-+*/%]/.test(s)) return 'a list'
  if (/^\{/.test(s)) return 'a dictionary'
  if (/^\(.*,.*\)$/.test(s)) return null
  const texts: string[] = []
  s = s.replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => {
    const t = (a ?? b) as string
    texts.push(t.trim() === '' ? (t ? 'a space' : 'empty text') : /[^\w\s,.!?'’-]/.test(t) ? '?' : /^\d+$/.test(t) && t.length > 1 ? [...t].map((d) => ONES[Number(d)]).join(' ') : /^\d$/.test(t) ? ONES[Number(t)] : t.length === 1 ? t.toUpperCase() : t)
    return ` \u0001${texts.length - 1} `
  })
  if (texts.includes('?')) return null
  s = s.replace(/\b(\w+)\(([^()]*)\)/g, (_, f, x) => `${f} ${x.trim() ? `of ${x}` : ''}`)
  s = s.replace(/(\w+)\[([^[\]]+)\]/g, '$1 $2').replace(/[()]/g, ' ')
  for (const [re, w] of OPS) s = s.replace(re, w)
  s = s.replace(/(^|[^\w.])-(?=\d)/g, '$1 minus ').replace(/\bnot in\b/g, 'missing from').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\b(None|null)\b/g, 'nothing')
  s = s.replace(/[A-Za-z_]\w*|\d+(?:\.\d+)?/g, (w, at: number) => (s[at - 1] === '\u0001' ? w : /^\d/.test(w) ? sayNumber(w) : sayName(w)))
  s = s.replace(/\u0001(\d+)/g, (_, i) => texts[Number(i)]).replace(/\s+/g, ' ').trim()
  if (/[[\]{}=<>\\/#@$%^&*_|~`]/.test(s) || s.split(' ').length > 16) return null
  return s
}

const place = (target: string): string => {
  const m = /^(\w+)\[(.+)\]$/.exec(target)
  if (m && !/[[\]]/.test(m[2])) return `${words(m[2]) ?? 'one place'} in ${sayName(m[1])}`
  return /^\w+$/.test(target) ? sayName(target) : /^self\.|^this\./.test(target) ? sayName(target.slice(5)) : `a place in ${sayName(/^\w+/.exec(target)?.[0] ?? 'the list')}`
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const end = (s: string) => cap(/[.!?]$/.test(s) ? s : `${s}.`)

export function spoken(frame: Pick<Frame, 'note' | 'check'>): string {
  const n = frame.note
  let m: RegExpExecArray | null
  if (frame.check) {
    const q = /\b(and|or)\b|&&|\|\|/.test(frame.check.text) ? null : words(frame.check.text)
    const yes = /^Yes, go/.test(n) ? 'Yes, so go around again.' : frame.check.ok ? 'Yes.' : /^No, so the loop/.test(n) ? 'No, so the loop stops.' : 'No, so skip it.'
    if (!q || /^(true|false)$/.test(q)) return frame.check.ok ? (/^Yes, go/.test(n) ? yes : 'That is true, so go inside.') : /^No, so/.test(n) ? yes : 'That is false, so skip it.'
    const two = /^(.+?) (equal to|different from|at least|at most|more than|less than|missing from|in) (.+)$/.exec(q)
    return two ? `Is ${two[1]} ${two[2]} ${two[3]}? ${yes}` : `Is it true? ${yes}`
  }
  if (/^Ready!/.test(n)) return "Okay, let's run it."
  if (/^Finished!/.test(n)) return 'Finished!'
  if ((m = /^Yes, go around again/.exec(n))) return 'Yes, so go around again.'
  if ((m = /^Round (\d+): (\w+) is (.+)$/.exec(n))) { const v = words(m[3]); return v ? `${cap(sayName(m[2]))} is ${v}.` : `Round ${sayNumber(m[1])}.` }
  if ((m = /^Round (\d+)/.exec(n))) return `Round ${sayNumber(m[1])}.`
  if ((m = /^(.+?) goes from (.+) to (.+)$/.exec(n))) {
    const [a, b] = [words(m[2]), words(m[3])]
    if (!a || !b || a === b || a.length + b.length > 60) return b && b.length < 40 ? `${cap(place(m[1]))} is now ${b}.` : `${cap(place(m[1]))} changes.`
    return `${cap(place(m[1]))} goes from ${a} to ${b}.`
  }
  if ((m = /^Put (.+) into (.+?)(?: at position (\d+))?$/.exec(n)) || (m = /^Set (.+) to (.+)$/.exec(n))) {
    if (n.startsWith('Set')) return m[1].includes(',') && /\[/.test(m[1]) ? 'Swap the two values.' : `Set ${m[1].split(',').map((x) => place(x.trim())).join(' and ')}.`
    const v = words(m[1])
    const where = place(m[2])
    if (v && /^an? /.test(v)) return `${cap(where)} is ${v}.`
    return v ? `Put ${v} into ${where}.` : `Put it into ${where}.`
  }
  if ((m = /^(\w+(?:\[.+?\])*) = (.+) = (.+)$/.exec(n))) {
    const [sum, v] = [words(m[2]), words(m[3])]
    if (sum && v && !/^an? /.test(v)) return `${cap(sum)} makes ${v}. That is ${place(m[1])}.`
    return v ? `${cap(place(m[1]))} is now ${v}.` : `${cap(place(m[1]))} changes.`
  }
  if ((m = /^Print “([\s\S]*)”$/.exec(n))) {
    const t = m[1].trim()
    const v = /^-?\d+(\.\d+)?$/.test(t) ? sayNumber(t) : /^[A-Za-z][\w\s,.!?'’:$-]*$/.test(t) && !/…$|_/.test(t) ? t.replace(/:/g, ',').replace(/\$\s*/g, '').replace(/-?\b\d+(\.\d+)?\b/g, (d) => sayNumber(d)) : null
    return v ? `Print: ${end(v)}` : 'Print it on the screen.'
  }
  if ((m = /^Give back ([\s\S]+)$/.exec(n))) { const v = words(m[1]); return v ? `Give back ${v}.` : 'Give back the answer.' }
  if ((m = /^Jump into (\w+)\((.*)\)$/.exec(n))) { const v = m[2].split(',').map((x) => words(x)); return m[2].trim() && v.every(Boolean) && v.length < 4 ? `Call ${sayName(m[1])} with ${v.join(' and ')}.` : `Call ${sayName(m[1])}.` }
  if ((m = /^Back from (\w+)/.exec(n))) return `Back from ${sayName(m[1])}.`
  if ((m = /^Learn a new (?:command|method): (\w+)/.exec(n))) return `Here is a new command, ${sayName(m[1])}.`
  if ((m = /^Learn a new kind of thing: (\w+)/.exec(n))) return `Here is a new class, ${sayName(m[1])}.`
  if ((m = /^(Add|Take|Remove|Squeeze) (.+?) (to the end of|out of|from|into) (\S+)/.exec(n))) { const v = words(m[2]); return `${m[1]} ${v ?? 'it'} ${m[3]} ${place(m[4])}.` }
  if ((m = /^(Sort|Empty|Flip|Delete) (\w+)/.exec(n))) return `${m[1]} ${sayName(m[2])}.`
  if ((m = /^(Move forward|Move backward|Turn left|Turn right|Draw a circle, radius|Pen size|Point to|Picked) (-?\d+(?:\.\d+)?)°?$/.exec(n))) return `${m[1]} ${sayNumber(m[2])}${n.endsWith('°') ? ' degrees' : ''}.`
  if (/^Use the color/.test(n)) return 'Pick a new color.'
  if (/^Go to \(/.test(n)) return 'Go to a new spot.'
  if ((m = /^Get the (\w+) toolbox ready/.exec(n))) return `Get the ${m[1]} toolbox ready.`
  // Anything else: say it when it is plain English, or stay short.
  return /^[A-Za-z][A-Za-z\s,.!?'’-]*$/.test(n) ? end(n) : 'Do this line.'
}

// When a sentence was never recorded (the learner's own code), one of these is
// said instead. The exact values are on the screen.
export const PLAIN: Record<string, string> = {
  yes: 'Yes.', no: 'No, so skip it.', again: 'Yes, so go around again.', stop: 'No, so the loop stops.', loop: 'Next one.', assign: 'Store this value.', update: 'Now it changes.',
  print: 'Print it on the screen.', call: 'Jump into the function.', return: 'Give back the answer.', start: "Okay, let's run it.", done: 'All done!', else: 'So do the other part.',
}
export function plain(frame: Pick<Frame, 'note' | 'check' | 'kind'>): string {
  if (frame.check) return /^Yes, go/.test(frame.note) ? PLAIN.again : /^No, so the loop/.test(frame.note) ? PLAIN.stop : frame.check.ok ? PLAIN.yes : PLAIN.no
  return PLAIN[frame.kind === 'check' ? 'else' : frame.kind] ?? PLAIN.update
}
