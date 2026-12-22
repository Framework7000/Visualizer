const BLOCKS: [string, string, string][] = [
  ['print', 'print("Hello")', 'c1'],
  ['variable', 'score = 10', 'c2'],
  ['list', 'nums = [5, 2, 8]', 'c2'],
  ['repeat', 'for i in range(5):\n    print(i)', 'c3'],
  ['while', 'while score > 0:\n    score -= 1', 'c3'],
  ['if / else', 'if score > 5:\n    print("Big")\nelse:\n    print("Small")', 'c4'],
  ['function', 'def greet(name):\n    print("Hi", name)\n\ngreet("Sam")', 'c5'],
  ['dictionary', 'ages = {"Ana": 9, "Leo": 10}', 'c2'],
  ['forward', 'forward(50)', 'c6'],
  ['turn', 'right(90)', 'c6'],
  ['color', 'color("#FF6AC6")', 'c6'],
]

export default function Blocks({ onPick }: { onPick: (snippet: string) => void }) {
  return (
    <div className="cx-blocks" aria-label="Code blocks">
      <span>Add</span>
      <div>{BLOCKS.map(([label, code, c]) => <button key={label} className={c} title={code} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(code)}>{label}</button>)}</div>
    </div>
  )
}
