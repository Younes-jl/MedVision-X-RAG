/**
 * Carte KPI moderne avec barre d'accent, icône, valeur tabulaire et barre de progression optionnelle.
 */
export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  cardClass = 'stat-card-brand',
  iconBg = 'bg-brand-50 text-brand-600',
  valueColor = 'text-slate-900',
  progress = null,
  progressColor = 'bg-brand-500',
}) {
  return (
    <div className={`stat-card ${cardClass} flex flex-col justify-between`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
            {label}
          </div>
          <div className={`mt-2 text-2xl sm:text-[26px] font-extrabold tracking-tight tabular-nums leading-none ${valueColor}`}>
            {value}
          </div>
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg} ring-1 ring-inset ring-black/5`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
      </div>

      <div className="mt-3.5 space-y-1.5">
        {typeof progress === 'number' && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        )}
        {sub && <div className="text-xs font-medium text-slate-400 truncate">{sub}</div>}
      </div>
    </div>
  );
}
