import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartSpec } from '../types';

const PALETTE = ['#E53935', '#171717', '#525252', '#9CA3AF', '#DC2626', '#737373'];

export function InlineChart({ chart }: { chart: ChartSpec }) {
  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-4 space-y-3">
      <div className="text-xs font-semibold text-[#171717] dark:text-white">{chart.title}</div>
      <div className="w-full h-56">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'bar' ? (
            <BarChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: '#737373' }} />
              <YAxis tick={{ fontSize: 11, fill: '#737373' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#171717',
                  border: '1px solid #333',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#fff',
                }}
              />
              <Bar dataKey={chart.yKey} fill="#E53935" radius={[6, 6, 0, 0]} />
            </BarChart>
          ) : chart.type === 'line' ? (
            <LineChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: '#737373' }} />
              <YAxis tick={{ fontSize: 11, fill: '#737373' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#171717',
                  border: '1px solid #333',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#fff',
                }}
              />
              <Line
                type="monotone"
                dataKey={chart.yKey}
                stroke="#E53935"
                strokeWidth={2}
                dot={{ r: 3, fill: '#E53935' }}
              />
            </LineChart>
          ) : (
            <PieChart>
              <Pie
                data={chart.data}
                dataKey={chart.yKey}
                nameKey={chart.xKey}
                cx="50%"
                cy="50%"
                outerRadius={78}
                label={{ fontSize: 11 }}
              >
                {chart.data.map((_entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#171717',
                  border: '1px solid #333',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#fff',
                }}
              />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
