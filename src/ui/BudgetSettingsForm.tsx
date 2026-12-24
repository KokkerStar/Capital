import { useId, useState, type FormEvent, type JSX } from 'react';
import { useBudgetSettings, useCapitalService } from '../app';
import {
  validateBudgetSettings,
  type BudgetSettings,
  type BudgetValidationCode,
  type SavingsRateMode,
} from '../domain';
import { budgetTexts, budgetValidationMessage, texts } from './texts';

type FieldErrors = Partial<Record<'budgetStartYear' | 'fromDay', BudgetValidationCode>>;

const SAVINGS_RATE_OPTIONS: readonly { value: SavingsRateMode; label: string }[] = [
  { value: 'allocated', label: budgetTexts.savingsRateAllocated },
  { value: 'notSpent', label: budgetTexts.savingsRateNotSpent },
];

function parseNumber(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text);
}

function SettingsFields({ initial }: { initial: BudgetSettings }): JSX.Element {
  const service = useCapitalService();
  const [year, setYear] = useState(String(initial.budgetStartYear));
  const [shiftEnabled, setShiftEnabled] = useState(initial.lateIncomeShift.enabled);
  const [fromDay, setFromDay] = useState(String(initial.lateIncomeShift.fromDay));
  const [savedSettings, setSavedSettings] = useState(initial);
  const [mode, setMode] = useState<SavingsRateMode>(initial.savingsRateMode);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const yearId = useId();
  const yearErrorId = useId();
  const yearHintId = useId();
  const dayId = useId();
  const dayErrorId = useId();
  const modeName = useId();

  function handleShiftChange(enabled: boolean): void {
    setShiftEnabled(enabled);
    setSaved(false);
    const { fromDay: savedDay } = savedSettings.lateIncomeShift;
    const dayCheck = validateBudgetSettings({
      ...savedSettings,
      lateIncomeShift: { enabled, fromDay: parseNumber(fromDay) },
    });
    // Zablokowane pole z błędnym dniem uniemożliwiałoby zapis.
    if (!enabled && !dayCheck.ok) {
      setFromDay(String(savedDay));
      setErrors((prev) => ({ ...prev, fromDay: undefined }));
    }
  }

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
        budgetStartYear: parseNumber(year),
        lateIncomeShift: {
          enabled: shiftEnabled,
          fromDay: parseNumber(fromDay),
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
      setSavedSettings(result.value);
      setSaved(true);
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="budget-settings"
      aria-label={budgetTexts.settingsLegend}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
    >
      <div className="settings-card">
        <div className="settings-group field">
          <label htmlFor={yearId} className="settings-title">
            {budgetTexts.startYearLabel}
          </label>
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
            aria-describedby={errors.budgetStartYear ? `${yearErrorId} ${yearHintId}` : yearHintId}
          />
          {errors.budgetStartYear ? (
            <p id={yearErrorId} className="field-error">
              {budgetValidationMessage(errors.budgetStartYear)}
            </p>
          ) : null}
          <p id={yearHintId} className="settings-hint">
            {budgetTexts.startYearHint}
          </p>
        </div>

        <fieldset className="settings-group">
          <legend className="settings-title">{budgetTexts.shiftLegend}</legend>
          <label className="settings-option">
            <input
              type="checkbox"
              checked={shiftEnabled}
              onChange={(event) => handleShiftChange(event.target.checked)}
            />
            {budgetTexts.shiftEnabledLabel}
          </label>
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
        </fieldset>

        <fieldset className="settings-group">
          <legend className="settings-title">{budgetTexts.savingsRateLegend}</legend>
          <div className="settings-options">
            {SAVINGS_RATE_OPTIONS.map((option) => (
              <label key={option.value} className="settings-option">
                <input
                  type="radio"
                  name={modeName}
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => {
                    setMode(option.value);
                    setSaved(false);
                  }}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="settings-footer">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {texts.saveButton}
        </button>
        {/* Zawsze w DOM, żeby czytnik ogłosił zapis; pusty jest niewidoczny (T29). */}
        <p className="settings-status" role="status">
          {saved ? budgetTexts.settingsSaved : ''}
        </p>
      </div>
      {failed ? (
        <p className="field-error command-error" role="alert">
          {budgetTexts.commandError}
        </p>
      ) : null}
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
