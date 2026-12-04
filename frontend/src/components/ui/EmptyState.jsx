/**
 * État vide réutilisable pour tableaux, graphiques et listes.
 */
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="py-14 px-6 text-center space-y-3">
      {Icon && (
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      {description && (
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">{description}</p>
      )}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
