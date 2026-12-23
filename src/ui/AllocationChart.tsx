import type { JSX } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import type { AllocationRow } from './dashboardData';

const CHART_SIZE = 240;

export function AllocationChart({ rows }: { rows: readonly AllocationRow[] }): JSX.Element {
  const chartRows = rows.filter((row) => row.inChart);

  return (
    <div className="allocation-chart" aria-hidden="true" data-testid="allocation-chart">
      <PieChart width={CHART_SIZE} height={CHART_SIZE}>
        <Pie
          data={chartRows}
          dataKey="chartValueMinor"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={64}
          outerRadius={104}
          paddingAngle={chartRows.length > 1 ? 1 : 0}
          isAnimationActive={false}
        >
          {chartRows.map((row) => (
            <Cell key={row.id} fill={row.color} />
          ))}
        </Pie>
      </PieChart>
    </div>
  );
}

export default AllocationChart;
