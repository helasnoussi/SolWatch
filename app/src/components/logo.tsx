/** SolWatch mark: an eye whose iris holds a Solana-coloured gem. */
export function LogoMark({ className = "h-8 w-auto" }: { className?: string }) {
  // width/height keep the mark small even before the stylesheet has loaded.
  return (
    <svg viewBox="350 60 256 166" width="43" height="28" className={className} role="img" aria-label="SolWatch">
      <defs>
        <linearGradient id="sw-white" x1="0" x2="1">
          <stop offset="0" stopColor="#ebe8fb" />
          <stop offset="1" stopColor="#e2f7f1" />
        </linearGradient>
        <linearGradient id="sw-iris" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d35d0" />
          <stop offset="1" stopColor="#463a9e" />
        </linearGradient>
        <linearGradient id="sw-gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7a6ef2" />
          <stop offset="1" stopColor="#2fd3ae" />
        </linearGradient>
      </defs>
      <path d="M358 143 Q478 5 598 143 Q478 281 358 143 Z" fill="url(#sw-white)" />
      <circle cx="478" cy="143" r="50" fill="url(#sw-iris)" />
      <path d="M478 108 L508 143 L478 178 L448 143 Z" fill="url(#sw-gem)" />
      <path d="M478 108 L493 143 L478 178 L463 143 Z" fill="#fff" opacity="0.18" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className="h-7 w-auto" />
      <span className="flex flex-col leading-none">
        <span className="text-lg font-semibold tracking-tight">
          <span className="text-sol-purple">Sol</span>
          <span className="text-sol-green">Watch</span>
        </span>
        <span className="text-[10px] uppercase tracking-[0.2em] text-muted">on-chain intelligence</span>
      </span>
    </span>
  );
}
