'use client';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Daily gross sales (sen) as bars. The page also renders the same data as a table for screen readers. */
export function SalesChart({ data }: { data: { day: string; gross_sen: number; count: number }[] }) {
  const rows = data.map((d) => ({ day: d.day.slice(5), rm: d.gross_sen / 100, count: d.count }));
  return (
    <div className="h-64 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false} tabIndex={-1}>
          <CartesianGrid vertical={false} stroke="#DCE5F0" />
          <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#5B6478' }} tickLine={false} axisLine={{ stroke: '#727C93' }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis tick={{ fontSize: 12, fill: '#5B6478' }} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => `RM${v}`} />
          <Tooltip cursor={{ fill: '#EEF1F6' }} formatter={(v) => [`RM ${Number(v).toFixed(2)}`, 'Gross']} labelStyle={{ color: '#101D42', fontWeight: 700 }}
            contentStyle={{ border: '1px solid #DCE5F0', borderRadius: 2, fontSize: 13 }} />
          <Bar dataKey="rm" fill="#101D42" radius={[1, 1, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
