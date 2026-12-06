export function GitBranchGlyph({ size = 12, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={`shrink-0 text-[#6E6E77] ${className}`.trim()}
    >
      <circle cx="5" cy="3.5" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="5" cy="12.5" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="11.5" cy="5.5" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M5 5v6M5 9.5c0-2 6.5-1 6.5-2.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
