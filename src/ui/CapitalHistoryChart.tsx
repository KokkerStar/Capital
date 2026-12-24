import type { JSX } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatIsoDate,
  formatMoney,
  type CapitalHistoryPoint,
  type CurrencyCode,
  type IsoDate,
} from '../domain';
import { dateTicks, toTime, valueTicks } from './capitalHistoryData';
import { budgetTexts } from './texts';

const AXIS_TICK = { fill: 'var(--text-muted)' };
/** Przy większej liczbie wycen kropki zlewałyby się z linią. */
const MAX_DOTS = 24;
const DOT = { r: 4, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 };
const compactAmount = new Intl.NumberFormat('pl-PL', {
  notation: 'compact',
  maximumSignificantDigits: 4,
});

function monthTick(date: IsoDate): string {
  return `${budgetTexts.monthShort[Number(date.slice(5, 7)) - 1] ?? ''} ${date.slice(0, 4)}`;
}

export function CapitalHistoryChart({
  points,
  currency,
}: {
  points: readonly CapitalHistoryPoint[];
  currency: CurrencyCode;
}): JSX.Element {
  const first = points[0]?.date ?? '';
  const last = points.at(-1)?.date ?? '';
  const xTicks = dateTicks(first, last);
  const showDays = xTicks.some((date) => !date.endsWith('-01'));
  const yTicks = valueTicks(points);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={[...points]}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        accessibilityLayer={false}
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          type="number"
          scale="time"
          dataKey={(point: CapitalHistoryPoint) => toTime(point.date)}
          domain={['dataMin', 'dataMax']}
          ticks={xTicks.map(toTime)}
          tickFormatter={(time: number) => {
            const date = new Date(time).toISOString().slice(0, 10);
            return showDays ? formatIsoDate(date) : monthTick(date);
          }}
          tick={AXIS_TICK}
          tickMargin={8}
          tickLine={false}
          axisLine={{ stroke: 'var(--border-strong)' }}
          interval="preserveStartEnd"
        />
        <YAxis
          width="auto"
          domain={[yTicks[0] ?? 0, yTicks.at(-1) ?? 0]}
          ticks={yTicks}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => compactAmount.format(value / 100)}
        />
        <Tooltip
          isAnimationActive={false}
          cursor={{ stroke: 'var(--border-strong)' }}
          content={({ active, payload }) => {
            const point = payload[0]?.payload as CapitalHistoryPoint | undefined;
            return active && point ? (
              <div className="months-tooltip">
                <strong>{formatMoney(point.totalMinor, currency)}</strong>
                <div className="history-tooltip-date">{formatIsoDate(point.date)}</div>
              </div>
            ) : null;
          }}
        />
        <Line
          dataKey="totalMinor"
          type="linear"
          stroke="var(--primary)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          dot={points.length <= MAX_DOTS ? DOT : false}
          activeDot={{ ...DOT, r: 5 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default CapitalHistoryChart;
