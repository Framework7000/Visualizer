import { useEffect } from 'react'

const mac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform)
const KEYS: [string, string][] = [
  ['Ctrl Enter', 'Run'], ['Ctrl Space', 'Show suggestions'], ['Tab', 'Take the suggestion, or step in'], ['Shift Tab', 'Step out'],
  ['Ctrl /', 'Turn a line into a comment'], ['Alt ↑ ↓', 'Move a line'], ['Shift Alt ↑ ↓', 'Copy a line'], ['Ctrl Shift K', 'Delete a line'],
  ['Ctrl D', 'Select the next same word'], ['Ctrl Alt ↑ ↓', 'Type on many lines'], ['Ctrl A', 'Select all the code'], ['Ctrl L', 'Select the line'],
  ['Ctrl F', 'Find and replace'], ['Ctrl G', 'Go to a line'], ['Ctrl Z', 'Undo'], ['Ctrl Y', 'Redo'], ['Ctrl S', 'Save'], ['Ctrl ]', 'Indent'],
]

export default function Shortcuts({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="cx-find-back" onClick={onClose}>
      <div className="cx-find cx-keys" role="dialog" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <h3>Shortcuts</h3>
        <dl>{KEYS.map(([k, what]) => <div key={k}><dt>{k.split(' ').map((x) => <kbd key={x}>{mac ? x.replace('Ctrl', '⌘').replace('Alt', '⌥') : x}</kbd>)}</dt><dd>{what}</dd></div>)}</dl>
      </div>
    </div>
  )
}
