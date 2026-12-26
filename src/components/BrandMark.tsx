interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  status?: 'active' | 'inactive' | 'none';
  ringClassName?: string;
  className?: string;
}

export function BrandMark({
  size = 'md',
  status = 'none',
  ringClassName = 'ring-white dark:ring-[#0D0D10]',
  className = '',
}: BrandMarkProps) {
  const dims = size === 'sm' ? 'w-6 h-6 rounded-md' : size === 'lg' ? 'w-9 h-9 rounded-xl' : 'w-7 h-7 rounded-lg';
  const iconDims = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';
  const dotSize = size === 'sm' ? 'w-2 h-2' : size === 'lg' ? 'w-3 h-3' : 'w-2.5 h-2.5';

  return (
    <span className={`relative inline-flex shrink-0 ${className}`} aria-hidden="true">
      <span
        className={`inline-flex items-center justify-center ${dims} bg-zinc-950 text-amber-400 dark:bg-amber-400 dark:text-zinc-950 shadow-sm`}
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
      {status !== 'none' && (
        <span
          className={`absolute -bottom-0.5 -left-0.5 ${dotSize} rounded-full ring-2 ${ringClassName} transition-colors ${
            status === 'active'
              ? 'bg-blue-500'
              : 'bg-zinc-400 dark:bg-zinc-500'
          }`}
        >
          {status === 'active' && (
            <span className="absolute inset-0 rounded-full bg-blue-400 animate-ping opacity-60" />
          )}
        </span>
      )}
    </span>
  );
}
