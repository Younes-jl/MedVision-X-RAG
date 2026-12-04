import { Activity } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export function RecentConfidenceChart({ results = [] }) {
  const chartData = [...results]
    .slice(0, 8)
    .reverse()
    .map((r) => ({
      label: `#${r.id}`,
      confidence: typeof r.confidence === 'number' ? Math.round(r.confidence * 100) : 0,
      prediction: r.prediction,
      modelName: r.modelName || 'Modèle IA',
    }));

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Confiance des analyses récentes</h2>
          <p className="text-xs text-slate-500">
            Indice de confiance (%) sur les derniers examens traités
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Pneumonie
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Normal
          </span>
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                formatter={(value, _name, item) => [
                  `${value}% (${item.payload.modelName})`,
                  'Confiance',
                ]}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 10px 25px rgba(15,23,42,0.08)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="confidence" radius={[8, 8, 0, 0]} maxBarSize={38}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.label}
                    fill={entry.prediction === 'PNEUMONIA' ? '#e11d48' : '#10b981'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-slate-400 gap-2">
          <Activity className="h-8 w-8 text-slate-300" />
          <span>Aucune donnée de confiance disponible</span>
        </div>
      )}
    </div>
  );
}
