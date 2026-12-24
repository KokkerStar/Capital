import type { JSX } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from 'recharts';
import { BASE_CURRENCY, formatMoney, type BudgetKind, type MonthlyAmounts } from '../domain';
import { budgetTexts, monthLabel } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];
const AXIS_TICK = { fill: 'var(--text-muted)' };
const compactAmount = new Intl.NumberFormat('pl-PL', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Słupek o podstawie na osi, zaokrąglony tylko u góry. */
function barPath(x: number, bottom: number, width: number, height: number): string {
  const r = Math.min(width / 2, height, 3);
  return `M${x},${bottom}v${r - height}q0,${-r} ${r},${-r}h${width - 2 * r}q${r},0 ${r},${r}v${height - r}z`;
}

/** Szeroki jasny słupek planu, a na nim węższy słupek wykonania. */
function PlanBar({
  kind,
  row,
  x,
  y,
  width,
  height,
}: {
  kind: BudgetKind;
  row: MonthlyAmounts;
  x: number;
  y: number;
  width: number;
  height: number;
}): JSX.Element | null {
  const top = Math.max(row.tracked[kind], row.budget[kind]);
  if (top === 0) {
    return null;
  }
  const bottom = y + height;
  const color = `var(--chart-${kind})`;
  const planHeight = (height * row.budget[kind]) / top;
  const trackedHeight = (height * row.tracked[kind]) / top;
  const trackedWidth = width * 0.6;
  return (
    <g>
      {planHeight > 0 ? (
        <path
          d={barPath(x, bottom, width, planHeight)}
          style={{ fill: `color-mix(in srgb, ${color} var(--chart-plan-mix), var(--surface))` }}
        />
      ) : null}
      {trackedHeight > 0 ? (
        <path
          d={barPath(x + (width - trackedWidth) / 2, bottom, trackedWidth, trackedHeight)}
          style={{ fill: color }}
        />
      ) : null}
    </g>
  );
}

function MonthTooltip({ row }: { row: MonthlyAmounts }): JSX.Element {
  return (
    <div className="months-tooltip">
      <table>
        <caption>{monthLabel(row.month)}</caption>
        <thead>
          <tr>
            <th />
            <th>{budgetTexts.dashColTracked}</th>
            <th>{budgetTexts.dashPlan}</th>
          </tr>
        </thead>
        <tbody>
          {KINDS.map((kind) => (
            <tr key={kind}>
              <th>
                <span className="color-dot" style={{ backgroundColor: `var(--chart-${kind})` }} />
                {budgetTexts.kindTitles[kind]}
              </th>
              <td>{formatMoney(row.tracked[kind], BASE_CURRENCY)}</td>
              <td>{formatMoney(row.budget[kind], BASE_CURRENCY)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BudgetMonthsChart({ months }: { months: readonly MonthlyAmounts[] }): JSX.Element {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={[...months]}
        margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        barGap={1}
        barCategoryGap="14%"
        accessibilityLayer={false}
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey={(row: MonthlyAmounts) =>
            budgetTexts.monthShort[Number(row.month.slice(5, 7)) - 1] ?? ''
          }
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--border-strong)' }}
          interval="equidistantPreserveStart"
        />
        <YAxis
          width="auto"
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => compactAmount.format(value / 100)}
        />
        <Tooltip
          isAnimationActive={false}
          cursor={{ fill: 'var(--hover)' }}
          content={({ active, payload }) => {
            const row = payload[0]?.payload as MonthlyAmounts | undefined;
            return active && row ? <MonthTooltip row={row} /> : null;
          }}
        />
        {KINDS.map((kind) => (
          <Bar
            key={kind}
            dataKey={(row: MonthlyAmounts) => Math.max(row.tracked[kind], row.budget[kind])}
            isAnimationActive={false}
            shape={({ x, y, width, height, payload }: BarShapeProps) => (
              <PlanBar
                kind={kind}
                row={payload as MonthlyAmounts}
                x={x}
                y={y}
                width={width}
                height={height}
              />
            )}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export default BudgetMonthsChart;
