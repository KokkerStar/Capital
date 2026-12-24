import type { JSX } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import type { DashboardSlice } from './budgetDashboardData';

const CHART_SIZE = 160;

export function BudgetDonutChart({ slices }: { slices: readonly DashboardSlice[] }): JSX.Element {
  const single = slices.length === 1;
  return (
    <PieChart width={CHART_SIZE} height={CHART_SIZE} accessibilityLayer={false}>
      <Pie
        data={slices.map(({ label, amountMinor }) => ({ label, amountMinor }))}
        dataKey="amountMinor"
        nameKey="label"
        innerRadius={54}
        outerRadius={76}
        startAngle={90}
        endAngle={-270}
        stroke={single ? 'none' : 'var(--surface)'}
        strokeWidth={2}
        isAnimationActive={false}
      >
        {slices.map((slice) => (
          <Cell key={slice.id} fill={slice.color} />
        ))}
      </Pie>
    </PieChart>
  );
}

export default BudgetDonutChart;
