import { useId, useState, type FormEvent, type JSX } from 'react';
import { useBudgetSettings, useCapitalService } from '../app';
import type { BudgetSettings, BudgetValidationCode, SavingsRateMode } from '../domain';
import { budgetTexts, budgetValidationMessage, texts } from './texts';

type FieldErrors = Partial<Record<'budgetStartYear' | 'fromDay', BudgetValidationCode>>;

function SettingsFields({ initial }: { initial: BudgetSettings }): JSX.Element {
  const service = useCapitalService();
  const [year, setYear] = useState(String(initial.budgetStartYear));
  const [shiftEnabled, setShiftEnabled] = useState(initial.lateIncomeShift.enabled);
  const [fromDay, setFromDay] = useState(String(initial.lateIncomeShift.fromDay));
  const [mode, setMode] = useState<SavingsRateMode>(initial.savingsRateMode);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const yearId = useId();
  const yearErrorId = useId();
  const shiftId = useId();
  const dayId = useId();
  const dayErrorId = useId();
  const modeName = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setSaved(false);
    setFailed(false);
    try {
      const result = await service.updateBudgetSettings({
        budgetStartYear: year.trim() === '' ? Number.NaN : Number(year),
        lateIncomeShift: {
          enabled: shiftEnabled,
          fromDay: fromDay.trim() === '' ? Number.NaN : Number(fromDay),
        },
        savingsRateMode: mode,
      });
      if (!result.ok) {
        const next: FieldErrors = {};
        for (const issue of result.error) {
          if (issue.field === 'budgetStartYear' || issue.field === 'fromDay') {
            next[issue.field] ??= issue.code;
          }
        }
        setErrors(next);
        return;
      }
      setErrors({});
      setSaved(true);
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="budget-settings" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <fieldset className="form-fieldset">
        <legend className="form-legend">{budgetTexts.settingsLegend}</legend>

        <div className="field">
          <label htmlFor={yearId}>{budgetTexts.startYearLabel}</label>
          <input
            id={yearId}
            type="number"
            inputMode="numeric"
            value={year}
            onChange={(event) => {
              setYear(event.target.value);
              setSaved(false);
              setErrors((prev) => ({ ...prev, budgetStartYear: undefined }));
            }}
            aria-invalid={errors.budgetStartYear ? 'true' : undefined}
            aria-describedby={errors.budgetStartYear ? yearErrorId : undefined}
          />
          {errors.budgetStartYear ? (
            <p id={yearErrorId} className="field-error">
              {budgetValidationMessage(errors.budgetStartYear)}
            </p>
          ) : null}
        </div>

        <div className="field field-checkbox">
          <input
            id={shiftId}
            type="checkbox"
            checked={shiftEnabled}
            onChange={(event) => {
              setShiftEnabled(event.target.checked);
              setSaved(false);
            }}
          />
          <label htmlFor={shiftId}>{budgetTexts.shiftEnabledLabel}</label>
        </div>

        <div className="field">
          <label htmlFor={dayId}>{budgetTexts.shiftFromDayLabel}</label>
          <input
            id={dayId}
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            value={fromDay}
            disabled={!shiftEnabled}
            onChange={(event) => {
              setFromDay(event.target.value);
              setSaved(false);
              setErrors((prev) => ({ ...prev, fromDay: undefined }));
            }}
            aria-invalid={errors.fromDay ? 'true' : undefined}
            aria-describedby={errors.fromDay ? dayErrorId : undefined}
          />
          {errors.fromDay ? (
            <p id={dayErrorId} className="field-error">
              {budgetValidationMessage(errors.fromDay)}
            </p>
          ) : null}
        </div>

        <fieldset className="form-fieldset budget-radio-group">
          <legend className="form-legend">{budgetTexts.savingsRateLegend}</legend>
          <label className="radio-option">
            <input
              type="radio"
              name={modeName}
              value="allocated"
              checked={mode === 'allocated'}
              onChange={() => {
                setMode('allocated');
                setSaved(false);
              }}
            />
            {budgetTexts.savingsRateAllocated}
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name={modeName}
              value="notSpent"
              checked={mode === 'notSpent'}
              onChange={() => {
                setMode('notSpent');
                setSaved(false);
              }}
            />
            {budgetTexts.savingsRateNotSpent}
          </label>
        </fieldset>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {texts.saveButton}
          </button>
        </div>
        <p className="status-message" role="status">
          {saved ? budgetTexts.settingsSaved : ''}
        </p>
        {failed ? (
          <p className="field-error command-error" role="alert">
            {budgetTexts.commandError}
          </p>
        ) : null}
      </fieldset>
    </form>
  );
}

export function BudgetSettingsForm(): JSX.Element {
  const settings = useBudgetSettings();
  const [initial, setInitial] = useState<BudgetSettings | undefined>(undefined);

  if (settings !== undefined && initial === undefined) {
    setInitial(settings);
  }

  if (initial === undefined) {
    return (
      <p className="status-message" role="status">
        {budgetTexts.loading}
      </p>
    );
  }

  return <SettingsFields initial={initial} />;
}
