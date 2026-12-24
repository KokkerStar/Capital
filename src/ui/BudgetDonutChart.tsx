import type { JSX } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import { sliceFill, type DashboardSlice } from './budgetDashboardData';

const CHART_SIZE = 160;

export function BudgetDonutChart({ slices }: { slices: readonly DashboardSlice[] }): JSX.Element {
  return (
    <div className="budget-donut" aria-hidden="true" data-testid="budget-donut">
      <PieChart width={CHART_SIZE} height={CHART_SIZE}>
        <Pie
          data={[...slices]}
          dataKey="amountMinor"
          nameKey="label"
          cx="50%"
          cy="50%"
          innerRadius={44}
          outerRadius={72}
          paddingAngle={slices.length > 1 ? 1 : 0}
          stroke={slices.length > 1 ? 'var(--surface)' : 'none'}
          strokeWidth={2}
          isAnimationActive={false}
        >
          {slices.map((slice) => (
            <Cell key={slice.id} fill={sliceFill(slice.color)} />
          ))}
        </Pie>
      </PieChart>
    </div>
  );
}

export default BudgetDonutChart;
