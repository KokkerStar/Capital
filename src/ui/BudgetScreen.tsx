import { useState, type JSX } from 'react';
import { BudgetCategoriesSection } from './BudgetCategoriesSection';
import { BudgetDashboardSection } from './BudgetDashboardSection';
import { BudgetPlanSection } from './BudgetPlanSection';
import { BudgetSettingsForm } from './BudgetSettingsForm';
import { BudgetTransactionsSection } from './BudgetTransactionsSection';
import { budgetTexts } from './texts';

type BudgetTab = 'dashboard' | 'categories' | 'plan' | 'transactions' | 'settings';

export function BudgetScreen(): JSX.Element {
  const [tab, setTab] = useState<BudgetTab>('dashboard');

  return (
    <section aria-labelledby="budget-screen-title">
      <h2 id="budget-screen-title" className="screen-title">
        {budgetTexts.title}
      </h2>
      <div className="budget-tabs" role="group" aria-label={budgetTexts.tabsLabel}>
        <button
          type="button"
          className={`nav-btn${tab === 'dashboard' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'dashboard'}
          onClick={() => setTab('dashboard')}
        >
          {budgetTexts.tabDashboard}
        </button>
        <button
          type="button"
          className={`nav-btn${tab === 'categories' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'categories'}
          onClick={() => setTab('categories')}
        >
          {budgetTexts.tabCategories}
        </button>
        <button
          type="button"
          className={`nav-btn${tab === 'plan' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'plan'}
          onClick={() => setTab('plan')}
        >
          {budgetTexts.tabPlan}
        </button>
        <button
          type="button"
          className={`nav-btn${tab === 'transactions' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'transactions'}
          onClick={() => setTab('transactions')}
        >
          {budgetTexts.tabTransactions}
        </button>
        <button
          type="button"
          className={`nav-btn${tab === 'settings' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'settings'}
          onClick={() => setTab('settings')}
        >
          {budgetTexts.tabSettings}
        </button>
      </div>
      {tab === 'dashboard' ? <BudgetDashboardSection /> : null}
      {tab === 'categories' ? <BudgetCategoriesSection /> : null}
      {tab === 'plan' ? <BudgetPlanSection /> : null}
      {tab === 'transactions' ? <BudgetTransactionsSection /> : null}
      {tab === 'settings' ? <BudgetSettingsForm /> : null}
    </section>
  );
}
