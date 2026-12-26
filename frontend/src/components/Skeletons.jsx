export function CardSkeleton({ className = 'h-28' }) {
  return <div className={`skeleton rounded-xl border border-slate-200/70 ${className}`} />;
}

export function TableRowSkeleton({ rows = 5 }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-48 rounded" />
            <div className="skeleton h-3 w-32 rounded" />
          </div>
          <div className="skeleton hidden h-6 w-16 rounded-full sm:block" />
          <div className="skeleton hidden h-8 w-24 rounded-lg md:block" />
        </div>
      ))}
    </div>
  );
}

export function PageLoader({ label = 'Loading workspace...' }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
