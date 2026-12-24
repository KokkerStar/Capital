import type { JSX } from 'react';
import { Cell, Pie, PieChart } from 'recharts';
import type { AllocationRow } from './dashboardData';

const DEFAULT_SIZE = 240;
const INNER_RADIUS_RATIO = 64 / 240;
const OUTER_RADIUS_RATIO = 104 / 240;

export function AllocationChart({
  rows,
  size = DEFAULT_SIZE,
}: {
  rows: readonly AllocationRow[];
  size?: number;
}): JSX.Element {
  const chartRows = rows.filter((row) => row.inChart);

  return (
    <div
      className="allocation-chart"
      style={{ flexBasis: size, width: size, height: size }}
      aria-hidden="true"
      data-testid="allocation-chart"
    >
      <PieChart width={size} height={size}>
        <Pie
          data={chartRows}
          dataKey="chartValueMinor"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={size * INNER_RADIUS_RATIO}
          outerRadius={size * OUTER_RADIUS_RATIO}
          paddingAngle={chartRows.length > 1 ? 1 : 0}
          stroke="var(--surface)"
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
