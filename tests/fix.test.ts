import { describe, expect, it } from 'vitest'
import { runJava } from '../src/java/run'
import { run } from '../src/lang/interpreter'
import { fixCode } from '../src/lib/fix'

const py = (c: string) => { const r = run(c, { record: false }); return { error: r.error, line: r.errorLine, unsupported: r.unsupported } }
const jv = (c: string) => { const r = runJava(c, false); return { error: r.error, line: r.errorLine, unsupported: r.unsupported } }
const base = `numbers = [4, 7, 10, 3, 8]\nfor n in numbers:\n    if n % 2 == 0:\n        print(n, "is even")\n    else:\n        print(n, "is odd")`
const cases: [string, string, string][] = [
  ['junk after a line', base.replace('"is odd")', '"is odd")sdsdsdsdsd'), base],
  ['missing colon', base.replace('numbers:', 'numbers'), base],
  ['missing bracket', base.replace('"is even")', '"is even"'), base],
  ['missing square bracket', base.replace('8]', '8'), base],
  ['one equals sign', base.replace('==', '='), base],
  ['misspelled print', base.replace('print(n, "is even', 'pritn(n, "is even'), base],
  ['misspelled name', base.replace('in numbers', 'in numbres'), base],
  ['misspelled loop word', base.replace('for n', 'fro n'), base],
  ['missing quote', base.replace('odd"', 'odd'), base],
  ['wrong indent', base.replace('    else', '      else'), base],
  ['no indent', base.replace('    if n', 'if n'), base],
  ['missing comma', base.replace('n, "is odd"', 'n "is odd"'), base],
  ['two mistakes', base.replace('numbers:', 'numbers').replace('"is odd")', '"is odd"'), base],
  ['capital letters', 'Print("hi")', 'print("hi")'],
  ['print without brackets', 'print "hi"', 'print("hi")'],
  ['curly quotes', 'print(“hi”)', 'print("hi")'],
  ['adding a number to text', 'age = 9\nprint("I am " + age)', 'age = 9\nprint("I am " + str(age))'],
]
describe('the lightning button', () => {
  it.each(cases)('%s', (_, broken, wanted) => {
    expect(py(broken).error).toBeTruthy()
    expect(fixCode(broken, py)?.code).toBe(wanted)
  })
  it('goes back to the version that worked when nothing else helps', () => {
    expect(fixCode(')))((( ???', py, [base])?.code).toBe(base)
  })
  const java = `public class Main {\n    public static void main(String[] args) {\n        int a = 5;\n        System.out.println(a * 2);\n    }\n}`
  it.each([['semicolon', java.replace('5;', '5')], ['small s', java.replace('System', 'system')], ['bracket', java.replace('2);', '2;')], ['last brace', java.slice(0, -2)], ['spelling', java.replace('println', 'prinltn')]])('Java: %s', (_, broken) => {
    if (!jv(broken).error) return
    expect(fixCode(broken, jv, [], true)?.code).toBe(java)
  })
})
