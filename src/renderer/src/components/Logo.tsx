export function Logo({ size = 26 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="lens-gold" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd166" />
          <stop offset="1" stopColor="#d99b16" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#11161f" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="8.25" stroke="url(#lens-gold)" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M9 20.5V12" stroke="url(#lens-gold)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M9 16.5H13V21" stroke="url(#lens-gold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="15" r="5.2" stroke="url(#lens-gold)" strokeWidth="2.2" />
      <path d="M23.8 18.8L27 22" stroke="url(#lens-gold)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}
