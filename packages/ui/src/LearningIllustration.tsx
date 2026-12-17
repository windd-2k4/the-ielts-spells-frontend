/** Decorative study materials. Color follows the owning learning workspace. */
export function LearningIllustration({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 240 180" fill="none" aria-hidden="true" focusable="false">
      <ellipse cx="124" cy="153" rx="91" ry="10" fill="currentColor" opacity=".08" />
      <circle cx="126" cy="87" r="70" fill="currentColor" opacity=".06" />
      <g transform="rotate(10 175 62)">
        <rect x="148" y="27" width="54" height="67" rx="7" fill="var(--learning-paper, var(--surface, white))" stroke="currentColor" strokeWidth="2" />
        <path d="m159 44 5 5 10-11M180 44h12M159 63h32M159 73h24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M35 81c29-7 56-5 85 12v64c-29-17-56-19-85-12V81Z" fill="currentColor" opacity=".16" />
      <path d="M205 81c-29-7-56-5-85 12v64c29-17 56-19 85-12V81Z" fill="currentColor" opacity=".25" />
      <path d="M43 70c25-4 51 0 77 15 26-15 52-19 77-15v67c-25-4-51 0-77 15-26-15-52-19-77-15V70Z" fill="var(--learning-paper, var(--surface, white))" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M120 85v67M57 87c16-1 32 3 48 11M57 101c16-1 32 3 48 11M57 115c16-1 32 3 48 11M135 98c16-8 32-12 48-11M135 112c16-8 32-12 48-11M135 126c10-5 19-8 29-10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      <path d="M91 76v28l-8-8-8 3V72" fill="currentColor" opacity=".65" />
      <g transform="rotate(30 196 123)">
        <rect x="190" y="96" width="10" height="52" rx="2" fill="currentColor" />
        <path d="m190 148 5 12 5-12" fill="currentColor" opacity=".5" />
        <path d="M195 100v43" stroke="var(--learning-paper, var(--surface, white))" strokeWidth="2" opacity=".7" />
      </g>
      <path d="m61 32 3 9 9 3-9 3-3 9-3-9-9-3 9-3 3-9ZM213 56v10m-5-5h10M27 115v8m-4-4h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
