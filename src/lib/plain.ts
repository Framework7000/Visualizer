// Says in plain words what is wrong with a line. Used for the messages of real Python;
// the easy engine already talks this way.
const KIND: Record<string, string> = { str: 'text', int: 'a number', float: 'a number', list: 'a list', dict: 'a dictionary', tuple: 'a group ( )', set: 'a set', bool: 'True or False', NoneType: 'nothing (None)', function: 'a function', builtin_function_or_method: 'a command', range: 'a range', type: 'a type', module: 'a library' }
const kind = (t: string) => KIND[t] ?? `a ${t}`
const plus = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export const LIBS: Record<string, string> = { np: 'import numpy as np', plt: 'import matplotlib.pyplot as plt', pd: 'import pandas as pd', nx: 'import networkx as nx', sns: 'import seaborn as sns', dt: 'import datetime as dt' }
export const TOOLS: Record<string, string> = {
  randint: 'random', choice: 'random', shuffle: 'random', uniform: 'random', sample: 'random', randrange: 'random', choices: 'random',
  sqrt: 'math', pi: 'math', ceil: 'math', floor: 'math', sin: 'math', cos: 'math', tan: 'math', factorial: 'math', gcd: 'math', radians: 'math', degrees: 'math', hypot: 'math', log: 'math',
  sleep: 'time', Counter: 'collections', defaultdict: 'collections', deque: 'collections', OrderedDict: 'collections', namedtuple: 'collections', datetime: 'datetime', date: 'datetime', timedelta: 'datetime',
  dataclass: 'dataclasses', field: 'dataclasses', Enum: 'enum', permutations: 'itertools', combinations: 'itertools', product: 'itertools', reduce: 'functools', lru_cache: 'functools', cache: 'functools', partial: 'functools', mean: 'statistics', median: 'statistics', stdev: 'statistics', mode: 'statistics', ABC: 'abc', abstractmethod: 'abc', Path: 'pathlib', Decimal: 'decimal', Fraction: 'fractions', heappush: 'heapq', heappop: 'heapq',
}
export const MODULES = ['random', 'math', 'time', 'datetime', 'json', 'os', 'sys', 're', 'string', 'statistics', 'itertools', 'collections', 'functools', 'turtle', 'calendar', 'copy', 'heapq', 'bisect', 'textwrap', 'csv', 'uuid', 'hashlib', 'base64', 'operator', 'decimal', 'fractions', 'typing', 'enum', 'dataclasses', 'asyncio', 'threading', 'numpy', 'pandas', 'matplotlib', 'sympy']

function syntax(m: string, line: string): string {
  let r: RegExpExecArray | null
  if (/expected ':'/.test(m)) return 'A colon : is missing at the end of the line.'
  if ((r = /'(.)' was never closed/.exec(m))) return `The bracket ${r[1]} is opened but never closed.`
  if ((r = /unmatched '(.)'/.exec(m))) return `There is one ${r[1]} too many.`
  if ((r = /closing parenthesis '(.)' does not match opening parenthesis '(.)'/.exec(m))) return `A ${r[2]} is closed with the wrong bracket ${r[1]}.`
  if (/unterminated (f-)?string|EOL while scanning|unterminated triple/.test(m)) return 'A quote is opened but never closed.'
  if (/expected an indented block after (.+?) on line (\d+)/.test(m)) { r = /expected an indented block after (.+?) on line (\d+)/.exec(m)!; return `This line belongs to line ${r[2]}, so it needs 4 spaces in front.` }
  if (/expected an indented block/.test(m)) return 'This line needs 4 spaces in front.'
  if (/unexpected indent/.test(m)) return 'There are too many spaces in front of this line.'
  if (/unindent does not match|inconsistent use of tabs/.test(m)) return 'The spaces in front do not match the lines above.'
  if (/Maybe you meant '==' or|Maybe you meant '=='/.test(m)) return 'One = gives a value. To compare, write two: =='
  if (/cannot assign to/.test(m)) return 'The name must be on the left side of the =, and the value on the right.'
  if (/Perhaps you forgot a comma/.test(m)) return 'A comma or a quote is missing between two things.'
  if (/Missing parentheses in call to 'print'/.test(m)) return 'print needs brackets: print( … )'
  if (/invalid decimal literal|leading zeros/.test(m)) return 'A number and letters are stuck together. A name cannot start with a number.'
  if (/invalid character|invalid non-printable/.test(m)) return 'There is a sign here that Python does not know.'
  if (/'return' outside function/.test(m)) return 'return only works inside a function.'
  if (/'break' outside loop/.test(m)) return 'break only works inside a loop.'
  if (/'continue' not properly in loop/.test(m)) return 'continue only works inside a loop.'
  if (/f-string/.test(m)) return 'Something inside the { } of the text is not right.'
  if (/expected 'except' or 'finally'/.test(m)) return 'try needs an except below it.'
  if (/duplicate argument/.test(m)) return 'The function has two inputs with the same name.'
  if (/^\s*(else|elif)\b/.test(line)) return 'This else has no if above it that lines up.'
  return 'Python cannot read this line. Look for a missing sign or an extra word.'
}

/** One short sentence about what is wrong. `line` is the text of the wrong line. */
export function plain(error: string, line = ''): string {
  const m = /^(\w*(?:Error|Exception|Iteration|Interrupt|Warning|Exit)): ?([\s\S]*)$/.exec(error.trim())
  if (!m) return error
  const [, type, text] = m
  let r: RegExpExecArray | null
  switch (type) {
    case 'SyntaxError': case 'IndentationError': case 'TabError': return syntax(text, line)
    case 'NameError': case 'UnboundLocalError': {
      if ((r = /cannot access local variable '(\w+)'/.exec(text))) return `"${r[1]}" was made outside this function. Add "global ${r[1]}" as the first line of the function.`
      const n = /'(\w+)'/.exec(text)?.[1] ?? ''
      if (new RegExp(`\\b${n}\\s*\\.`).test(line) && (LIBS[n] || MODULES.includes(n))) return `"${n}" is a library. It must be imported first.`
      if (TOOLS[n]) return `"${n}" comes from the library ${TOOLS[n]}. It must be imported first.`
      if (new RegExp(`\\b${n}\\s*\\(`).test(line)) return `There is no command called "${n}".`
      return `"${n}" has no value yet.`
    }
    case 'TypeError':
      if (/can only concatenate str|must be str, not/.test(text)) return 'Text and numbers cannot be added. Turn the number into text with str( ).'
      if ((r = /unsupported operand type\(s\) for (.+?): '(\w+)' and '(\w+)'/.exec(text))) return `${kind(r[2])} and ${kind(r[3])} do not work with ${r[1].replace(/ or .*/, '')}.`.replace(/^./, (c) => c.toUpperCase())
      if ((r = /'(.+?)' not supported between instances of '(\w+)' and '(\w+)'/.exec(text))) return `Python cannot compare ${kind(r[2])} with ${kind(r[3])}.`
      if ((r = /missing (\d+) required positional arguments?: (.+)/.exec(text))) return `The function still needs ${r[2].replace(/'/g, '"')} inside the ( ).`
      if ((r = /takes (?:from \d+ to )?(\d+) positional arguments? but (\d+) (?:was|were) given/.exec(text))) return `The function takes ${plus(Number(r[1]), 'thing')}, but got ${r[2]}.`
      if ((r = /'(\w+)' object is not callable/.exec(text))) return `This is ${kind(r[1])}, not a function, so ( ) after it does not work.`
      if ((r = /'(\w+)' object is not iterable|argument of type '(\w+)' is not iterable|cannot unpack non-iterable (\w+)/.exec(text))) return `You cannot go through ${kind(r[1] ?? r[2] ?? r[3])} one by one.${/int|float/.test(r[1] ?? '') ? ' Use range( ).' : ''}`
      if ((r = /'(\w+)' object is not subscriptable/.exec(text))) return `You cannot use [ ] on ${kind(r[1])}.`
      if ((r = /'(\w+)' object does not support item assignment/.exec(text))) return `Parts of ${kind(r[1])} cannot be changed.`
      if ((r = /object of type '(\w+)' has no len/.exec(text))) return `len( ) does not work on ${kind(r[1])}.`
      if ((r = /list indices must be integers.*not (\w+)|string indices must be integers/.exec(text))) return 'The number inside [ ] must be a whole number.'
      if ((r = /'(\w+)' object cannot be interpreted as an integer/.exec(text))) return `A whole number is needed here, not ${kind(r[1])}.`
      if ((r = /got an unexpected keyword argument '(\w+)'/.exec(text))) return `The function has no input called "${r[1]}".`
      return `The values here do not fit together. (${text})`
    case 'ZeroDivisionError': return 'You cannot divide by 0.'
    case 'IndexError': return /pop from empty/.test(text) ? 'The list is empty, so there is nothing to take out.' : /string/.test(text) ? 'The text is not that long.' : 'The list does not have that many items. Counting starts at 0.'
    case 'KeyError': return `The dictionary has no key ${text.replace(/^there is no /, '')}.`
    case 'ValueError':
      if ((r = /invalid literal for int\(\) with base 10: (.+)/.exec(text))) return `${r[1].replace(/^'|'$/g, '"')} is not a whole number.`
      if ((r = /could not convert string to float: (.+)/.exec(text))) return `${r[1].replace(/^'|'$/g, '"')} is not a number.`
      if (/not in list|substring not found/.test(text)) return 'What you look for is not in there.'
      if ((r = /not enough values to unpack \(expected (?:at least )?(\d+), got (\d+)\)/.exec(text))) return `There are ${r[1]} names on the left, but only ${r[2]} values.`
      if ((r = /too many values to unpack \(expected (\d+)/.exec(text))) return `There are more values than the ${r[1]} names on the left.`
      if (/empty/.test(text)) return 'It is empty, so there is nothing to look at.'
      return `This value does not work here. (${text})`
    case 'AttributeError': {
      if ((r = /'(\w+)' object has no attribute '(\w+)'(?:\. Did you mean: '(\w+)')?/.exec(text))) return `${kind(r[1]).replace(/^./, (c) => c.toUpperCase())} cannot do ".${r[2]}".${r[3] ? ` Did you mean ".${r[3]}"?` : ''}`
      if ((r = /module '(\w+)' has no attribute '(\w+)'/.exec(text))) return `The library ${r[1]} has no "${r[2]}".`
      return text
    }
    case 'ModuleNotFoundError': { const m = /'([\w.]+)'/.exec(text)?.[1]; return m ? `The library "${m}" is not here. Check how its name is spelled.` : text }
    case 'ImportError': return (r = /cannot import name '(\w+)' from '([\w.]+)'/.exec(text)) ? `The library ${r[2]} has no "${r[1]}".` : text
    case 'RecursionError': return 'The function keeps calling itself and never stops.'
    case 'FileNotFoundError': { const f = /: '([^']+)'/.exec(text)?.[1].split(/[\\/]/).pop(); return f ? `There is no file called ${f}. Drop it on this page.` : 'That file does not exist here.' }
    case 'AssertionError': return text ? `The check failed: ${text}` : 'The check on this line is not true.'
    case 'OverflowError': return 'This number got too big.'
    case 'StopIteration': return 'There is nothing left to take.'
    default: return text || type
  }
}
