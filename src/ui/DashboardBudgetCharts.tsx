import { useMemo, type JSX } from 'react';
import {
  useBudgetCategories,
  useBudgetSettings,
  usePlanEntries,
  useToday,
  useTransactions,
} from '../app';
import { BudgetCategoriesCard } from './BudgetCategoriesCard';
import { buildBudgetDashboard } from './budgetDashboardData';
import { BudgetMonthsCard } from './BudgetMonthsCard';
import { budgetTexts } from './texts';

/** Wykresy budżetu na głównym Pulpicie: cały bieżący rok, bez wyboru okresu (D37). */
export function DashboardBudgetCharts(): JSX.Element | null {
  const today = useToday();
  const settings = useBudgetSettings();
  const year = Math.max(Number(today.slice(0, 4)), settings?.budgetStartYear ?? 0);
  const categories = useBudgetCategories({ includeArchived: true });
  const planEntries = usePlanEntries(year);
  const transactions = useTransactions();

  const view = useMemo(
    () =>
      categories && planEntries && transactions && settings
        ? buildBudgetDashboard({
            categories,
            planEntries,
            transactions,
            period: { kind: 'year', year },
            settings,
            today,
          })
        : undefined,
    [categories, planEntries, transactions, settings, year, today],
  );

  if (!view) {
    return null;
  }
  return (
    <div className="budget-dashboard">
      <BudgetMonthsCard
        year={year}
        months={view.months}
        title={`${budgetTexts.dashMainMonthsTitle} ${year}`}
      />
      <BudgetCategoriesCard
        sections={view.sections}
        slicesBy={view.slicesBy}
        title={`${budgetTexts.dashMainCategoriesTitle} ${year}`}
      />
    </div>
  );
}
