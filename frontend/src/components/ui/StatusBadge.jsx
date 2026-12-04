import { getPredictionLabel, getReportStatusLabel } from '../../utils/clinicalLabels';

export function PredictionBadge({ prediction }) {
  const isPneu = prediction === 'PNEUMONIA';
  return (
    <span className={`badge ${isPneu ? 'badge-pneumonia' : 'badge-normal'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${isPneu ? 'bg-rose-500' : 'bg-emerald-500'}`} />
      {getPredictionLabel(prediction)}
    </span>
  );
}

const VALIDATION_STYLES = {
  PUBLISHED: 'bg-medical-50 text-medical-700 ring-1 ring-inset ring-medical-200',
  VALIDATED: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
  DRAFT: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
};

export function ValidationBadge({ status }) {
  const style = VALIDATION_STYLES[status] || VALIDATION_STYLES.DRAFT;
  return <span className={`badge ${style}`}>{getReportStatusLabel(status)}</span>;
}

export function ConfidenceBar({ value, prediction }) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const pct = Math.round(value * 100);
  const barColor = prediction === 'PNEUMONIA' ? 'bg-rose-500' : 'bg-emerald-500';
  return (
    <div className="flex items-center gap-2.5 min-w-[110px]">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <span className="text-xs font-semibold text-slate-700 tabular-nums w-9 text-right">
        {pct}%
      </span>
    </div>
  );
}
