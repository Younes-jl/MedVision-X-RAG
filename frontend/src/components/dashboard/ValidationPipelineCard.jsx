import { CheckCircle2, Clock, Send } from 'lucide-react';

export function ValidationPipelineCard({ results = [] }) {
  const total = results.length;
  const draftCount = results.filter((r) => !r.validationStatus || r.validationStatus === 'DRAFT').length;
  const validatedCount = results.filter((r) => r.validationStatus === 'VALIDATED').length;
  const publishedCount = results.filter((r) => r.validationStatus === 'PUBLISHED').length;

  const stages = [
    {
      label: 'En attente de validation',
      count: draftCount,
      icon: Clock,
      bar: 'bg-amber-500',
      badge: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Validés par le médecin',
      count: validatedCount,
      icon: CheckCircle2,
      bar: 'bg-sky-500',
      badge: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Publiés au patient',
      count: publishedCount,
      icon: Send,
      bar: 'bg-medical-500',
      badge: 'bg-medical-50 text-medical-700',
    },
  ];

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="mb-4">
        <h2 className="text-base font-bold text-slate-900">Workflow de validation</h2>
        <p className="text-xs text-slate-500">Suivi des comptes-rendus récents</p>
      </div>

      <div className="space-y-4 my-auto">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const pct = total > 0 ? Math.round((stage.count / total) * 100) : 0;
          return (
            <div key={stage.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${stage.badge}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {stage.label}
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {stage.count} <span className="font-normal text-slate-400">({pct}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${stage.bar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
