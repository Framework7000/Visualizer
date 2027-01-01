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

const JAVA_BLOCKS: [string, string, string][] = [
  ['print', 'System.out.println("Howdy");', 'c1'],
  ['int', 'int score = 10;', 'c2'],
  ['double', 'double price = 2.5;', 'c2'],
  ['String', 'String word = "Texas";', 'c2'],
  ['array', 'int[] nums = {5, 2, 8};', 'c2'],
  ['for', 'for (int i = 0; i < 5; i++) {\n    System.out.println(i);\n}', 'c3'],
  ['while', 'while (score > 0) {\n    score--;\n}', 'c3'],
  ['if / else', 'if (score > 5) {\n    System.out.println("Big");\n} else {\n    System.out.println("Small");\n}', 'c4'],
  ['method', 'static int twice(int n) {\n    return n * 2;\n}', 'c5'],
]

interface Props {
  java?: boolean
  onPick: (snippet: string) => void
  onDrag: (x: number, y: number) => void
  onDrop: (x: number, y: number, snippet: string) => void
}

// Click a block to add it, or drag it onto the exact line.
export default function Blocks({ java, onPick, onDrag, onDrop }: Props) {
  function grab(e: React.PointerEvent, code: string, color: string) {
    if (e.button !== 0) return
    e.preventDefault()
    const [x0, y0] = [e.clientX, e.clientY]
    let ghost: HTMLDivElement | null = null
    const move = (ev: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return
        ghost = document.createElement('div')
        ghost.className = `cx-ghost ${color}`
        ghost.textContent = code
        document.body.appendChild(ghost)
      }
      ghost.style.transform = `translate(${ev.clientX + 16}px, ${ev.clientY + 14}px)`
      onDrag(ev.clientX, ev.clientY)
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (ghost) {
        ghost.remove()
        onDrop(ev.type === 'pointercancel' ? -1 : ev.clientX, ev.clientY, code)
      } else if (ev.type === 'pointerup') onPick(code)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return (
    <div className="cx-blocks" role="group" aria-label="Code blocks: click to add, or drag into your code">
      {(java ? JAVA_BLOCKS : BLOCKS).map(([label, code, c]) => (
        <button key={label} className={c} title={code} onPointerDown={(e) => grab(e, code, c)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(code) } }}>{label}</button>
      ))}
    </div>
  )
}
