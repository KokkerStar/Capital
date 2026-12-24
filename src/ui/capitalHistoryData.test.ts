import { describe, expect, it } from 'vitest';
import { dateTicks, valueTicks } from './capitalHistoryData';

const at = (...totals: number[]) =>
  totals.map((totalMinor, i) => ({ date: `2026-01-0${i + 1}`, totalMinor }));

describe('dateTicks', () => {
  it('uses the first and last day for a short history', () => {
    expect(dateTicks('2026-01-05', '2026-02-20')).toEqual(['2026-01-05', '2026-02-20']);
  });

  it('uses month starts inside the range', () => {
    expect(dateTicks('2026-01-05', '2026-04-20')).toEqual([
      '2026-02-01',
      '2026-03-01',
      '2026-04-01',
    ]);
  });

  it('thins months to quarters and years', () => {
    expect(dateTicks('2026-01-01', '2026-12-20')).toEqual([
      '2026-01-01',
      '2026-04-01',
      '2026-07-01',
      '2026-10-01',
    ]);
    expect(dateTicks('2020-03-10', '2026-12-20')).toEqual([
      '2022-01-01',
      '2024-01-01',
      '2026-01-01',
    ]);
  });

  it('gives 2 to 6 ticks for any length of history', () => {
    for (let months = 0; months < 400; months++) {
      const year = 2000 + Math.floor(months / 12);
      const last = `${year}-${String((months % 12) + 1).padStart(2, '0')}-28`;
      const count = dateTicks('2000-01-15', last).length;
      expect(count, last).toBeGreaterThanOrEqual(2);
      expect(count, last).toBeLessThanOrEqual(6);
    }
  });
});

describe('valueTicks', () => {
  it('covers the data with round steps', () => {
    expect(valueTicks(at(1_000_000, 1_730_000))).toEqual([
      1_000_000, 1_200_000, 1_400_000, 1_600_000, 1_800_000,
    ]);
  });

  it('keeps a small change small', () => {
    const ticks = valueTicks(at(10_000_000, 10_001_000));
    expect(ticks.at(-1)! - ticks[0]!).toBeGreaterThanOrEqual(200_000);
  });

  it('handles flat, zero and negative values', () => {
    for (const points of [at(5000, 5000), at(0, 0), at(-3000, 2000), at(-500, -400)]) {
      const ticks = valueTicks(points);
      const values = points.map((point) => point.totalMinor);
      expect(ticks[0]).toBeLessThanOrEqual(Math.min(...values));
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(Math.max(...values));
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(7);
    }
  });
});
