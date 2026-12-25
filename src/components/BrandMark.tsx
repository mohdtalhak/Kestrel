interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const dims = size === 'sm' ? 'w-6 h-6 rounded-md' : size === 'lg' ? 'w-9 h-9 rounded-xl' : 'w-7 h-7 rounded-lg';
  const iconDims = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${dims} bg-zinc-950 text-amber-400 dark:bg-amber-400 dark:text-zinc-950 shadow-sm ${className}`}
      aria-hidden="true"
    >
      {/* Sharp geometric Kestrel wing/key glyph */}
      <svg className={iconDims} viewBox="0 0 24 24" fill="none">
        <path
          d="M4 5.5L11.5 12L4 18.5V5.5Z"
          fill="currentColor"
        />
        <path
          d="M12.5 12L20 4.5V10.5L15.2 12L20 13.5V19.5L12.5 12Z"
          fill="currentColor"
          fillOpacity="0.88"
        />
      </svg>
    </span>
  );
}
