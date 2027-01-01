// The CodeNext mark: a graduation cap whose top is made of the code signs < / >.
export function Cap({ size = 46, draw = false }: { size?: number; draw?: boolean }) {
  return (
    <svg className={`cx-cap ${draw ? 'draw' : ''}`} width={size} height={size} viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id="cn-a" x1="5" y1="8" x2="26" y2="40" gradientUnits="userSpaceOnUse"><stop stopColor="#22D3EE" /><stop offset="1" stopColor="#3B82F6" /></linearGradient>
        <linearGradient id="cn-b" x1="36" y1="8" x2="58" y2="38" gradientUnits="userSpaceOnUse"><stop stopColor="#A78BFA" /><stop offset="1" stopColor="#D946EF" /></linearGradient>
        <linearGradient id="cn-c" x1="14" y1="42" x2="48" y2="54" gradientUnits="userSpaceOnUse"><stop stopColor="#2563EB" /><stop offset="1" stopColor="#8B5CF6" /></linearGradient>
      </defs>
      <path d="M14 40v6.500C14 52 22.500 56 32 56s18-4 18-9.500V40l-14.700 8.300a6.700 6.700 0 01-6.600 0z" fill="url(#cn-c)" />
      <g className="code" strokeWidth="6.600">
        <path pathLength={1} d="M20.500 13L4.500 24l16 11" stroke="url(#cn-a)" />
        <path pathLength={1} d="M35 13l-6 22" stroke="var(--ink)" strokeWidth="5" />
        <path pathLength={1} d="M43.500 13l16 11-16 11" stroke="url(#cn-b)" />
      </g>
      <g className="tassel"><path d="M59.500 25v16" stroke="#FBBF24" strokeWidth="3.600" /><path d="M59.500 41l-3 9h6z" fill="#FBBF24" stroke="#FBBF24" strokeWidth="2.600" /></g>
    </svg>
  )
}

export default function Logo() {
  return (
    <span className="cx-logo">
      <Cap />
      <span className="cx-word" aria-label="CodeNext">
        <span>Code</span><b>Ne</b>
        <svg viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeWidth="9" aria-hidden="true">
          <defs>
            <linearGradient id="cn-x1" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse"><stop stopColor="#C084FC" /><stop offset="1" stopColor="#EC4899" /></linearGradient>
            <linearGradient id="cn-x2" x1="6" y1="35" x2="36" y2="4" gradientUnits="userSpaceOnUse"><stop stopColor="#38BDF8" /><stop offset=".45" stopColor="#8B5CF6" /><stop offset=".62" stopColor="#F97316" /><stop offset="1" stopColor="#FBBF24" /></linearGradient>
          </defs>
          <path pathLength={1} d="M8 9L31 35" stroke="url(#cn-x1)" /><path pathLength={1} d="M7 35L33 5" stroke="url(#cn-x2)" />
        </svg>
        <b>t</b>
      </span>
    </span>
  )
}
