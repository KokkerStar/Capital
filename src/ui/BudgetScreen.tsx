import { useState, type JSX } from 'react';
import { BudgetCategoriesSection } from './BudgetCategoriesSection';
import { BudgetDashboardSection } from './BudgetDashboardSection';
import { BudgetImportSection } from './BudgetImportSection';
import { BudgetPlanSection } from './BudgetPlanSection';
import { BudgetSettingsForm } from './BudgetSettingsForm';
import { BudgetTransactionsSection } from './BudgetTransactionsSection';
import { budgetTexts, importTexts } from './texts';

type BudgetTab = 'dashboard' | 'categories' | 'plan' | 'transactions' | 'import' | 'settings';

const TABS: readonly { tab: BudgetTab; label: string }[] = [
  { tab: 'dashboard', label: budgetTexts.tabDashboard },
  { tab: 'categories', label: budgetTexts.tabCategories },
  { tab: 'plan', label: budgetTexts.tabPlan },
  { tab: 'transactions', label: budgetTexts.tabTransactions },
  { tab: 'import', label: importTexts.tab },
  { tab: 'settings', label: budgetTexts.tabSettings },
];

export function BudgetScreen(): JSX.Element {
  const [tab, setTab] = useState<BudgetTab>('dashboard');

  return (
    <section aria-labelledby="budget-screen-title">
      <h2 id="budget-screen-title" className="screen-title budget-title">
        {budgetTexts.title}
      </h2>
      <div className="budget-tabs" role="group" aria-label={budgetTexts.tabsLabel}>
        {TABS.map((item) => (
          <button
            key={item.tab}
            type="button"
            className={`nav-btn${tab === item.tab ? ' nav-btn-active' : ''}`}
            aria-pressed={tab === item.tab}
            onClick={(event) => {
              setTab(item.tab);
              // Pasek przewija się w bok (D27); jsdom nie ma tej funkcji.
              event.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'dashboard' ? <BudgetDashboardSection /> : null}
      {tab === 'categories' ? <BudgetCategoriesSection /> : null}
      {tab === 'plan' ? <BudgetPlanSection /> : null}
      {tab === 'transactions' ? <BudgetTransactionsSection /> : null}
      {tab === 'import' ? <BudgetImportSection /> : null}
      {tab === 'settings' ? <BudgetSettingsForm /> : null}
    </section>
  );
}
