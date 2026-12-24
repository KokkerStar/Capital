import { useState, type JSX } from 'react';
import { BudgetCategoriesSection } from './BudgetCategoriesSection';
import { BudgetSettingsForm } from './BudgetSettingsForm';
import { budgetTexts } from './texts';

type BudgetTab = 'categories' | 'settings';

export function BudgetScreen(): JSX.Element {
  const [tab, setTab] = useState<BudgetTab>('categories');

  return (
    <section aria-labelledby="budget-screen-title">
      <h2 id="budget-screen-title" className="screen-title">
        {budgetTexts.title}
      </h2>
      <div className="budget-tabs" role="group" aria-label={budgetTexts.tabsLabel}>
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
          className={`nav-btn${tab === 'settings' ? ' nav-btn-active' : ''}`}
          aria-pressed={tab === 'settings'}
          onClick={() => setTab('settings')}
        >
          {budgetTexts.tabSettings}
        </button>
      </div>
      {tab === 'categories' ? <BudgetCategoriesSection /> : <BudgetSettingsForm />}
    </section>
  );
}
