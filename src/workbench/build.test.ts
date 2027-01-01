import { describe, expect, it } from 'vitest'
import { build, guarded } from './build'
import { unclosed } from './say'
import { joined } from './useProgram'

const site = [
  { name: 'index.html', text: '<!DOCTYPE html>\n<html>\n<head>\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n<h1>Hi</h1>\n<script src="script.js"></script>\n<p>End</p>\n</body>\n</html>' },
  { name: 'style.css', text: 'h1 {\n  color: red;\n}' }, { name: 'script.js', text: 'let a = 1;\nlet b = 2;\nnope();' },
]
describe('website builder', () => {
  const { html, where } = build(site, 'index.html', '1', {}, false), lines = html.split('\n')
  it('puts every file in the page and knows where each line came from', () => {
    expect(where(lines.findIndex((l) => l.includes('nope();')) + 1)).toEqual({ file: 'script.js', line: 3 })
    expect(where(lines.findIndex((l) => l.includes('color: red')) + 1)).toEqual({ file: 'style.css', line: 2 })
    expect(where(lines.findIndex((l) => l.includes('<p>End')) + 1)).toEqual({ file: 'index.html', line: 9 })
  })
  it('uses style.css and script.js even when nobody linked them', () => {
    const loose = build([{ name: 'index.html', text: '<h1>Hi</h1>' }, site[1], site[2]], 'index.html', '1', {}, false).html
    expect(loose).toContain('color: red')
    expect(loose).toContain('nope();')
  })
  it('guards every kind of loop', () => {
    expect(guarded('while (x) y()')).toBe('while (x) {__loop();y()}')
    expect(guarded('for (;;) { a() }')).toBe('for (;;) {__loop(); a() }')
    expect(guarded('do { a() } while (x)')).toBe('do {__loop(); a() } while (x)')
    expect(guarded('for (const a of b)\n  if (a) c()')).toBe('for (const a of b)\n  {__loop();if (a) c()}')
    expect(guarded('const s = "while (1) {}"')).toBe('const s = "while (1) {}"')
  })
  it('finds tags that are not closed', () => {
    expect(unclosed({ name: 'a.html', text: '<div>\n<p>ok\n<b>bold\n</div>' }).map((m) => [m.line, m.text])).toEqual([[3, '<b> is not closed']])
    expect(unclosed(site[0])).toEqual([])
  })
  it('joins Java files', () => {
    const j = joined('java', [{ name: 'Main.java', text: 'public class Main {\n}' }, { name: 'Dog.java', text: 'import java.util.*;\npublic class Dog {\n}' }])
    expect(j.code).toBe('import java.util.*;\npublic class Main {\n}\nclass Dog {\n}')
    expect(j.file(4)).toEqual({ file: 'Dog.java', line: 2 })
  })
})
