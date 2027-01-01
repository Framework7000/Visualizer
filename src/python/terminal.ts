// Turns everything a program wrote into the lines a person would see: a new line
// starts at \n, \r goes back to the start of the line, and "clear" wipes the
// screen. Color codes stay in the text and are drawn by the page (see ansi).
export class Terminal {
  private lines: string[][] = [[]] // one cell per letter, with its color code in front
  private col = 0
  private color = ''
  private shown: string[] | null = null

  feed(text: string) {
    if (!text) return
    this.shown = null
    const re = /\x1b\[([\d;?]*)([A-Za-z])|\x1b\][^\x07]*\x07|\x1b[()][A-Z0-9]|[\s\S]/gu
    for (const m of text.matchAll(re)) {
      const c = m[0]
      if (m[2]) this.code(m[2], m[1])
      else if (c[0] === '\x1b' && c.length > 1) continue
      else if (c === '\n') { this.lines.push([]); this.col = 0 }
      else if (c === '\r') this.col = 0
      else if (c === '\b') this.col = Math.max(0, this.col - 1)
      else if (c === '\t') { do this.put(' '); while (this.col % 8) }
      else if (c === '\x07' || c === '\x0c') continue
      else this.put(c)
    }
  }

  private put(c: string) {
    const line = this.lines[this.lines.length - 1]
    while (line.length < this.col) line.push(' ')
    line[this.col++] = this.color + c
  }

  private code(what: string, n: string) {
    if (what === 'm') this.color = !n || n === '0' ? '' : `\x1b[${n}m`.replace(/^\x1b\[0;/, '\x1b[')
    else if (what === 'J' || what === 'H') { if (n !== '0') { this.lines = [[]]; this.col = 0 } }
    else if (what === 'K') this.lines[this.lines.length - 1].length = this.col
    else if (what === 'A') { for (let i = Number(n || 1); i > 0 && this.lines.length > 1; i--) this.lines.pop() }
    else if (what === 'C') this.col += Number(n || 1)
    else if (what === 'D') this.col = Math.max(0, this.col - Number(n || 1))
  }

  get(): string[] {
    if (this.shown) return this.shown
    const all = this.lines.map((l) => {
      let last = ''
      return l.map((c) => {
        const at = c.lastIndexOf('m')
        const color = c[0] === '\x1b' ? c.slice(0, at + 1) : ''
        const out = color === last ? c.slice(color.length) : color ? c : `\x1b[0m${c}`
        last = color
        return out
      }).join('')
    })
    if (all[all.length - 1] === '') all.pop()
    return (this.shown = all)
  }
}

const HUE = ['#8b90a8', '#ff6b81', '#4ade80', '#fbbf24', '#60a5fa', '#e879f9', '#22d3ee', 'inherit']
// Splits a line into its colored parts.
export function ansi(line: string): { text: string; color?: string; bold?: boolean; back?: string }[] {
  if (!line.includes('\x1b')) return [{ text: line }]
  const out: { text: string; color?: string; bold?: boolean; back?: string }[] = []
  let now: { color?: string; bold?: boolean; back?: string } = {}
  for (const part of line.split(/(\x1b\[[\d;]*m)/)) {
    const m = /^\x1b\[([\d;]*)m$/.exec(part)
    if (!m) { if (part) out.push({ text: part, ...now }); continue }
    now = {}
    const n = m[1].split(';').map(Number)
    for (let i = 0; i < n.length; i++) {
      const c = n[i]
      if (c === 1) now.bold = true
      else if ((c >= 30 && c <= 37) || (c >= 90 && c <= 97)) now.color = HUE[c % 10]
      else if ((c >= 40 && c <= 47) || (c >= 100 && c <= 107)) now.back = HUE[c % 10]
      else if ((c === 38 || c === 48) && n[i + 1] === 2) { now[c === 38 ? 'color' : 'back'] = `rgb(${n.slice(i + 2, i + 5).join()})`; i += 4 }
      else if ((c === 38 || c === 48) && n[i + 1] === 5) { now[c === 38 ? 'color' : 'back'] = color256(n[i + 2]); i += 2 }
    }
  }
  return out
}
const color256 = (n: number) => {
  if (n < 16) return HUE[n % 8]
  if (n > 231) { const g = 8 + (n - 232) * 10; return `rgb(${g},${g},${g})` }
  const v = (x: number) => (x ? 55 + x * 40 : 0)
  return `rgb(${v(Math.floor((n - 16) / 36))},${v(Math.floor((n - 16) / 6) % 6)},${v((n - 16) % 6)})`
}
// The same text without its colors.
export const bare = (s: string) => (s.includes('\x1b') ? s.replace(/\x1b\[[\d;]*m/g, '') : s)
