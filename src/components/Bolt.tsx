import { useId } from 'react'

// The solid lightning mark that repairs a mistake.
export default function Bolt({ line, onFix, big = false, label = false, busy = false }: { line?: number | null; onFix: () => void; big?: boolean; label?: boolean; busy?: boolean }) {
  const id = useId()
  const text = busy ? 'Fixing' : line ? `Fix line ${line}` : 'Fix it'
  return (
    <button className={`cx-bolt ${big ? 'huge' : ''} ${busy ? 'busy' : ''}`} onClick={onFix} disabled={busy} aria-label={text} title={text}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id={id} x1="6" y1="1" x2="17" y2="23" gradientUnits="userSpaceOnUse"><stop stopColor="#FDE68A" /><stop offset=".5" stopColor="#FBBF24" /><stop offset="1" stopColor="#F59E0B" /></linearGradient></defs><path fill={`url(#${id})`} d="M13.900 1.300a.9.9 0 011.500.9L13.700 8.900h5.600a1.100 1.100 0 01.86 1.800L10.100 22.700a.9.9 0 01-1.560-.8l1.560-7.800H4.700a1.100 1.100 0 01-.86-1.800z" /></svg>
      {(big || label) && <span>{text}</span>}
    </button>
  )
}
