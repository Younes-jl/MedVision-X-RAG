import { FileCheck2 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

const PIE_COLORS = ['#e11d48', '#10b981'];

export function PredictionDistributionChart({ totalAnalyses, pneumoniaCount, normalCount }) {
  const pieData = [
    { name: 'Suspicion de pneumonie', value: pneumoniaCount, color: PIE_COLORS[0] },
    { name: 'Aucun signe évocateur', value: normalCount, color: PIE_COLORS[1] },
  ];

  const pneuPct = totalAnalyses > 0 ? Math.round((pneumoniaCount / totalAnalyses) * 100) : 0;
  const normPct = totalAnalyses > 0 ? Math.round((normalCount / totalAnalyses) * 100) : 0;

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Répartition clinique</h2>
          <p className="text-xs text-slate-500">Distribution des prédictions IA</p>
        </div>
        <span className="badge bg-slate-100 text-slate-700 tabular-nums">
          {totalAnalyses} examen{totalAnalyses === 1 ? '' : 's'}
        </span>
      </div>

      {totalAnalyses > 0 ? (
        <>
          <div className="relative h-56 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={4}
                  cornerRadius={6}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 10px 25px rgba(15,23,42,0.08)',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {totalAnalyses}
              </span>
              <span className="text-[11px] font-medium text-slate-400">Analyses</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="rounded-xl bg-rose-50/70 px-3.5 py-2.5 border border-rose-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Pneumonie
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-extrabold text-rose-700 tabular-nums">{pneumoniaCount}</span>
                <span className="text-xs font-semibold text-rose-600/80 tabular-nums">{pneuPct}%</span>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50/70 px-3.5 py-2.5 border border-emerald-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Normal
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-extrabold text-emerald-700 tabular-nums">{normalCount}</span>
                <span className="text-xs font-semibold text-emerald-600/80 tabular-nums">{normPct}%</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-slate-400 gap-2">
          <FileCheck2 className="h-8 w-8 text-slate-300" />
          <span>Aucun examen analysé pour le moment</span>
        </div>
      )}
    </div>
  );
}
