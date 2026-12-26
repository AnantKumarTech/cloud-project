export default function BrandLogo({ size = 'md', showTagline = false }) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${dims} flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-sm`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 15a4 4 0 004 4h9.5a3.5 3.5 0 00.5-6.96A5.5 5.5 0 006.3 9.7 4 4 0 003 15z"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 11v5m0-5l-2 2m2-2l2 2" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`${textSize} font-bold tracking-tight text-slate-900`}>
          Campus<span className="text-blue-600">Drive</span>
        </span>
        {showTagline && (
          <p className="text-[11px] font-medium text-slate-500">ABES Multi-Tenant Cloud</p>
        )}
      </div>
    </div>
  );
}
