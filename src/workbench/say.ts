// Mistakes of a website in simple words.
import { parser } from '@lezer/html'
import type { Mark } from './Pad'
import type { Doc } from './projects'

export function simply(text: string): string {
  let r: RegExpExecArray | null
  if ((r = /^ReferenceError: (?:Can't find variable: )?(\S+)(?: is not defined)?/.exec(text))) return `"${r[1]}" does not exist yet. Check the spelling.`
  if ((r = /Cannot (?:read|set) properties of (null|undefined) \((?:reading|setting) '(\w+)'\)/.exec(text))) return r[1] === 'null' ? `Nothing was found on the page here, so .${r[2]} cannot work. Check the id.` : `This has no value yet, so .${r[2]} cannot work.`
  if (/null is not an object|undefined is not an object/.test(text)) return 'Nothing was found here. Check the id or the name.'
  if ((r = /^TypeError: (.+?) is not a function/.exec(text))) return `"${r[1]}" is not a command. Check the spelling.`
  if (/Assignment to constant variable/.test(text)) return 'A const cannot change. Write let instead of const.'
  if ((r = /Identifier '(\w+)' has already been declared/.exec(text))) return `"${r[1]}" was made twice. Remove the second let or const.`
  if (/Unexpected end of input/.test(text)) return 'Something is still open. A } or ) is missing at the end.'
  if (/missing \) after argument list/.test(text)) return 'A ) is missing in this line.'
  if ((r = /Unexpected token '?(.+?)'?$/.exec(text))) return `The ${r[1]} is not right here. Look for a missing or extra sign.`
  if (/Invalid or unexpected token/.test(text)) return 'This cannot be read. Is a quote missing?'
  if (/Unexpected (identifier|string|number)/.test(text)) return 'A sign is missing before this word.'
  if (/This loop never ends/.test(text)) return 'This loop never ends, so it was stopped.'
  return text.replace(/^(Error|TypeError|SyntaxError|RangeError): /, '')
}

// Tags that were opened and never closed.
export function unclosed(d: Doc): Mark[] {
  const out: Mark[] = [], text = d.text ?? ''
  const line = (at: number) => text.slice(0, at).split('\n').length
  parser.parse(text).iterate({ enter: (n) => {
    if (out.length > 4) return false
    if (n.name === 'MismatchedCloseTag') out.push({ file: d.name, line: line(n.from), text: `${text.slice(n.from, n.to)} closes nothing`, soft: true })
    if (n.name !== 'Element') return
    const open = n.node.getChild('OpenTag'), name = open?.getChild('TagName')
    if (!open || !name || n.node.getChild('CloseTag') || n.node.getChild('SelfClosingTag')) return
    const tag = text.slice(name.from, name.to).toLowerCase()
    if (/^(html|head|body|p|li|dt|dd|tr|td|th|thead|tbody|tfoot|option|optgroup|colgroup|br|hr|img|input|meta|link|source|area|base|col|embed|track|wbr)$/.test(tag)) return
    out.push({ file: d.name, line: line(open.from), text: `<${tag}> is not closed`, soft: true })
  } })
  return out
}
