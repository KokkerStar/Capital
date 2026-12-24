import {
  pluralPl,
  type BudgetKind,
  type BudgetValidationCode,
  type AmountParseError,
  type BackupCounts,
  type BackupIssue,
  type ValidationCode,
} from '../domain';

export const DEFAULT_CLASS_COLOR = '#64748b';

export const texts = {
  appTitle: 'Capital',
  loading: 'Wczytywanie…',
  storageUnavailable:
    'Ta przeglądarka nie pozwala zapisywać danych lokalnie (np. w trybie prywatnym). Otwórz Capital w zwykłym oknie.',
  outdatedError:
    'Capital otwarto w nowszej wersji w innej karcie. Odśwież stronę, żeby dalej pracować.',
  unknownError: 'Coś poszło nie tak. Odśwież stronę.',
  commandError: 'Nie udało się zapisać zmian. Odśwież stronę i spróbuj ponownie.',

  navLabel: 'Widoki',
  navDashboard: 'Pulpit',
  navClasses: 'Klasy i pozycje',
  navBackup: 'Kopia zapasowa',
  navBudget: 'Budżet',

  backupTitle: 'Kopia zapasowa',
  backupDescription:
    'Kopia to plik JSON z wszystkimi Twoimi danymi. Zostaje na Twoim urządzeniu; aplikacja nigdzie go nie wysyła.',
  exportSectionTitle: 'Eksport',
  downloadBackupButton: 'Pobierz kopię',
  importSectionTitle: 'Import',
  importFileLabel: 'Wczytaj kopię z pliku',
  importErrorTitle: 'Nie można wczytać tego pliku. Dane nie zostały zmienione.',
  fileTooLargeError: 'Plik jest za duży (maks. 10 MB).',
  replaceDataButton: 'Zastąp dane',
  downloadCurrentFirstButton: 'Najpierw pobierz obecne dane',
  importSuccess: 'Dane przywrócone z kopii.',
  persistenceSectionTitle: 'Przechowywanie danych',
  persistencePersisted: 'Przeglądarka nie usunie Twoich danych automatycznie.',
  persistenceNotPersisted:
    'Przeglądarka może usunąć dane, gdy zabraknie miejsca. Regularnie pobieraj kopię.',
  persistenceUnsupported: 'Regularnie pobieraj kopię zapasową swoich danych.',
  persistenceRequestButton: 'Chroń dane przed automatycznym usunięciem',
  persistenceDenied: 'Przeglądarka nie zgodziła się. Pobieraj kopię regularnie.',

  dashboardTitle: 'Pulpit',
  netCapitalLabel: 'Kapitał netto',
  noValuationsYet: 'Brak wycen',
  showByLabel: 'Pokaż według',
  showByClasses: 'Klas',
  showByHoldings: 'Pozycji',
  allocationByClassesCaption: 'Alokacja według klas',
  allocationByHoldingsCaption: 'Alokacja według pozycji',
  columnName: 'Nazwa',
  columnAmount: 'Kwota',
  columnShare: 'Udział',
  shareDash: '—',
  outsideChartTitle: 'Poza wykresem',
  negativeValuesNote: 'Wartości ujemne pomniejszają kapitał netto, ale nie są na wykresie.',
  emptyDashboardHint: 'Dodaj pozycje i ich wyceny, żeby zobaczyć alokację.',
  goToClassesButton: 'Przejdź do klas i pozycji',

  classesSectionTitle: 'Klasy aktywów',
  addClassTitle: 'Dodaj klasę',
  classNameLabel: 'Nazwa klasy',
  classColorLabel: 'Kolor',
  addClassButton: 'Dodaj klasę',
  emptyActiveClasses: 'Brak aktywnych klas aktywów.',

  addHoldingTitle: 'Dodaj pozycję',
  holdingNameLabel: 'Nazwa pozycji',
  holdingNoteLabel: 'Notatka',
  addHoldingButton: 'Dodaj pozycję',
  emptyHoldings: 'Brak pozycji w tej klasie.',

  valuationsButton: 'Wyceny',
  newValuationTitle: 'Nowa wycena',
  valuationAmountLabel: 'Kwota (PLN)',
  valuationDateLabel: 'Data',
  saveValuationButton: 'Zapisz wycenę',
  noValuation: 'Brak wyceny',
  asOfDatePrefix: 'z dnia',
  valuationsHistoryTitle: 'Historia wycen',
  emptyValuations: 'Brak wycen tej pozycji.',

  editButton: 'Edytuj',
  archiveButton: 'Archiwizuj',
  restoreButton: 'Przywróć',
  saveButton: 'Zapisz',
  cancelButton: 'Anuluj',
  deleteButton: 'Usuń',
  confirmDeleteButton: 'Potwierdź usunięcie',

  showArchivedLabel: 'Pokaż zarchiwizowane',
  archivedSectionTitle: 'Zarchiwizowane',
  archivedClassesTitle: 'Zarchiwizowane klasy',
  archivedHoldingsTitle: 'Zarchiwizowane pozycje',
  emptyArchived: 'Brak zarchiwizowanych elementów.',

  validation: {
    required: 'To pole jest wymagane.',
    tooLong: 'Tekst jest za długi.',
    invalidColor: 'Wybierz poprawny kolor.',
    invalidDate: 'Podaj poprawną datę.',
    futureDate: 'Data nie może być z przyszłości.',
    invalidAmount: 'Wpisz kwotę, np. 1 234,56.',
    tooManyDecimals: 'Maksymalnie 2 miejsca po przecinku.',
    outOfRange: 'Kwota jest za duża.',
    fallback: 'Nieprawidłowa wartość.',
  },
} as const;

export function amountErrorMessage(code: AmountParseError): string {
  switch (code) {
    case 'empty':
      return texts.validation.required;
    case 'invalidFormat':
      return texts.validation.invalidAmount;
    case 'tooManyDecimals':
      return texts.validation.tooManyDecimals;
    case 'outOfRange':
      return texts.validation.outOfRange;
  }
}

export function validationMessage(code: ValidationCode): string {
  switch (code) {
    case 'required':
      return texts.validation.required;
    case 'tooLong':
      return texts.validation.tooLong;
    case 'invalidColor':
      return texts.validation.invalidColor;
    case 'invalidDate':
      return texts.validation.invalidDate;
    case 'futureDate':
      return texts.validation.futureDate;
    case 'invalidAmount':
      return texts.validation.invalidAmount;
    default:
      return texts.validation.fallback;
  }
}

const ACTION_LABELS = {
  edit: texts.editButton,
  archive: texts.archiveButton,
  restore: texts.restoreButton,
} as const;

const KIND_LABELS = {
  class: 'klasę',
  holding: 'pozycję',
} as const;

export function itemLabel(
  action: 'edit' | 'archive' | 'restore',
  kind: 'class' | 'holding',
  name: string,
): string {
  return `${ACTION_LABELS[action]} ${KIND_LABELS[kind]} ${name}`;
}

export function holdingValuationsLabel(name: string): string {
  return `Wyceny pozycji ${name}`;
}

export function valuationDateText(formattedDate: string): string {
  return `${texts.asOfDatePrefix} ${formattedDate}`;
}

export function valuationActionLabel(action: 'edit' | 'delete', formattedDate: string): string {
  const prefix = action === 'edit' ? texts.editButton : texts.deleteButton;
  return `${prefix} wycenę z ${formattedDate}`;
}

export function lastValuationText(formattedDate: string): string {
  return `Ostatnia wycena: ${formattedDate}`;
}

export function unvaluedHoldingsText(names: readonly string[]): string {
  return `Bez wyceny: ${names.join(', ')}`;
}

export function backupDownloadedText(fileName: string): string {
  return `Pobrano plik ${fileName}.`;
}

export function backupIssueMessage(issue: BackupIssue): string {
  switch (issue.code) {
    case 'invalidJson':
      return 'Plik nie jest poprawnym plikiem JSON.';
    case 'notCapitalBackup':
      return 'To nie jest kopia zapasowa Capital.';
    case 'newerSchema':
      return 'Kopia pochodzi z nowszej wersji aplikacji. Odśwież aplikację i spróbuj ponownie.';
    case 'unsupportedSchema':
      return 'Nieobsługiwana wersja kopii.';
    case 'invalidField':
      return `Błędna wartość: ${issue.path}`;
    case 'duplicateId':
      return `Powtórzony identyfikator: ${issue.path}`;
    case 'missingReference':
      return `Brak powiązanego rekordu: ${issue.path}`;
    case 'unsupportedCurrency':
      return `Nieobsługiwana waluta: ${issue.path}`;
    case 'duplicatePlanEntry':
      return `Powtórzony wpis planu dla tej samej kategorii i miesiąca: ${issue.path}`;
  }
}

const PROBLEM_FORMS = { one: 'problem', few: 'problemy', many: 'problemów' } as const;
const CLASS_FORMS = { one: 'klasa', few: 'klasy', many: 'klas' } as const;
const HOLDING_FORMS = { one: 'pozycja', few: 'pozycje', many: 'pozycji' } as const;
const VALUATION_FORMS = { one: 'wycena', few: 'wyceny', many: 'wycen' } as const;

const BUDGET_CATEGORY_FORMS = { one: 'kategoria', few: 'kategorie', many: 'kategorii' } as const;
const PLAN_ENTRY_FORMS = { one: 'wpis planu', few: 'wpisy planu', many: 'wpisów planu' } as const;
const TRANSACTION_FORMS = { one: 'transakcja', few: 'transakcje', many: 'transakcji' } as const;

function formatBackupCounts(counts: BackupCounts): string {
  const capital = `${pluralPl(counts.assetClasses, CLASS_FORMS)}, ${pluralPl(counts.holdings, HOLDING_FORMS)}, ${pluralPl(counts.valuations, VALUATION_FORMS)}`;
  if (counts.budgetCategories + counts.budgetPlanEntries + counts.transactions === 0) {
    return capital;
  }
  return `${capital}; budżet: ${pluralPl(counts.budgetCategories, BUDGET_CATEGORY_FORMS)}, ${pluralPl(counts.budgetPlanEntries, PLAN_ENTRY_FORMS)}, ${pluralPl(counts.transactions, TRANSACTION_FORMS)}`;
}

export function backupMoreIssuesText(count: number): string {
  return `…i jeszcze ${pluralPl(count, PROBLEM_FORMS)}`;
}

export function formatLocalDateTime(iso: string, timeZone?: string): string | null {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(parsed);
}

export function backupPreviewSummary(formattedDate: string | null, counts: BackupCounts): string {
  const summaryCounts = formatBackupCounts(counts);
  return formattedDate
    ? `Kopia z dnia ${formattedDate}: ${summaryCounts}.`
    : `Kopia: ${summaryCounts}.`;
}

export function backupPreviewWarning(counts: BackupCounts): string {
  return `Wczytanie zastąpi wszystkie obecne dane (${formatBackupCounts(counts)}).`;
}

export const budgetTexts = {
  title: 'Budżet',
  tabsLabel: 'Sekcje budżetu',
  tabCategories: 'Kategorie',
  tabPlan: 'Plan',
  tabSettings: 'Ustawienia',
  tabTransactions: 'Transakcje',
  loading: 'Wczytywanie…',
  kindTitles: { income: 'Wpływy', expense: 'Wydatki', savings: 'Oszczędności' } as Record<
    BudgetKind,
    string
  >,
  emptyKind: 'Brak kategorii w tej grupie.',
  newCategoryLabel: 'Nowa kategoria',
  addButton: 'Dodaj',
  categoryNameLabel: 'Nazwa kategorii',
  renameButton: 'Zmień nazwę',
  moveUpButton: 'W górę',
  moveDownButton: 'W dół',
  archivedTitle: 'Zarchiwizowane',
  commandError: 'Nie udało się zapisać zmiany. Spróbuj ponownie.',
  planEmpty: 'Dodaj kategorie w zakładce Kategorie, aby zaplanować budżet.',
  planYearLabel: 'Rok planu',
  previousYear: 'Poprzedni rok',
  nextYear: 'Następny rok',
  planCategoryHeader: 'Kategoria',
  planTotalHeader: 'Suma',
  planSectionTotal: 'Razem',
  planToBeAllocated: 'Do rozdysponowania',
  planArchivedSuffix: '(archiwum)',
  monthShort: ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'],
  monthLong: [
    'styczeń',
    'luty',
    'marzec',
    'kwiecień',
    'maj',
    'czerwiec',
    'lipiec',
    'sierpień',
    'wrzesień',
    'październik',
    'listopad',
    'grudzień',
  ],
  kindSingular: { income: 'Wpływ', expense: 'Wydatek', savings: 'Oszczędność' } as Record<
    BudgetKind,
    string
  >,
  previousMonth: 'Poprzedni miesiąc',
  nextMonth: 'Następny miesiąc',
  txMonthLabel: 'Miesiąc transakcji',
  txSummaryLabel: 'Podsumowanie miesiąca',
  txSummaryIncome: 'Wpływy',
  txSummaryExpense: 'Wydatki',
  txSummarySavings: 'Oszczędności',
  txSummaryBalance: 'Saldo miesiąca',
  txSummaryClosing: 'Saldo na koniec miesiąca',
  txFilterKind: 'Rodzaj',
  txFilterCategory: 'Kategoria',
  txFilterAll: 'Wszystkie',
  txAdd: 'Dodaj transakcję',
  txListLabel: 'Transakcje miesiąca',
  txEmpty: 'Brak transakcji w tym miesiącu.',
  txNoCategories: 'Dodaj kategorie w zakładce Kategorie, aby zapisywać transakcje.',
  txFormAddLegend: 'Nowa transakcja',
  txFormEditLegend: 'Edycja transakcji',
  txDateLabel: 'Data',
  txKindLabel: 'Rodzaj',
  txCategoryLabel: 'Kategoria',
  txCategoryPlaceholder: 'Wybierz kategorię',
  txAmountLabel: 'Kwota',
  txDetailsLabel: 'Opis (opcjonalnie)',
  txBalance: 'Saldo:',
  txUnknownCategory: '(brak kategorii)',
  txErrors: {
    invalidDate: 'Podaj poprawną datę.',
    category: 'Wybierz kategorię.',
    positive: 'Wpisz kwotę większą od zera.',
    detailsTooLong: 'Opis może mieć najwyżej 500 znaków.',
  },
  linkPrefix: 'Powiązanie:',
  linkNone: 'Bez powiązania z kapitałem',
  linkButton: 'Powiąż',
  linkActionLabel: 'Powiąż z kapitałem',
  linkLabel: 'Powiązanie z kapitałem',
  linkNoneOption: 'Brak',
  linkClassesGroup: 'Klasy',
  linkHoldingsGroup: 'Pozycje',
  linkError: 'Wybierz aktywną klasę lub pozycję.',
  contributions: 'Wpłaty z budżetu:',
  tabDashboard: 'Pulpit',
  dashOther: 'Pozostałe',
  dashPeriodLabel: 'Okres',
  dashWholeYear: 'Cały rok',
  dashYearLabel: 'Rok pulpitu',
  dashKpiLabel: 'Podsumowanie okresu',
  dashOfPlan: 'z planu',
  dashBalance: 'Saldo okresu',
  dashSavingsRate: 'Stopa oszczędności',
  dashDays: 'Dni',
  dashNoValue: '—',
  dashColCategory: 'Kategoria',
  dashColTracked: 'Wykonanie',
  dashColBudget: 'Plan',
  dashColCompl: '% planu',
  dashColRemaining: 'Pozostało',
  dashColExcess: 'Przekroczenie',
  dashTotal: 'Razem',
  dashEmptySection: 'Brak danych w tym okresie.',
  dashNoCategories: 'Dodaj kategorie w zakładce Kategorie, aby zobaczyć pulpit.',
  dashChartsTitle: 'Największe kategorie',
  settingsLegend: 'Ustawienia budżetu',
  startYearLabel: 'Rok startowy',
  shiftEnabledLabel: 'Przesuwaj późne wpływy na następny miesiąc',
  shiftFromDayLabel: 'Od dnia miesiąca',
  savingsRateLegend: 'Stopa oszczędności',
  savingsRateAllocated: 'Odłożone ÷ wpływy',
  savingsRateNotSpent: '(Wpływy − wydatki) ÷ wpływy',
  settingsSaved: 'Zapisano ustawienia budżetu.',
  errors: {
    required: 'Podaj nazwę.',
    tooLong: 'Nazwa może mieć najwyżej 60 znaków.',
    duplicateName: 'Taka kategoria już istnieje w tej grupie.',
    outOfRange: 'Wartość poza zakresem.',
    fallback: 'Nieprawidłowa wartość.',
  },
} as const;

export function budgetValidationMessage(code: BudgetValidationCode): string {
  switch (code) {
    case 'required':
      return budgetTexts.errors.required;
    case 'tooLong':
      return budgetTexts.errors.tooLong;
    case 'duplicateName':
      return budgetTexts.errors.duplicateName;
    case 'outOfRange':
      return budgetTexts.errors.outOfRange;
    default:
      return budgetTexts.errors.fallback;
  }
}

export function budgetActionLabel(
  action: 'rename' | 'up' | 'down' | 'archive' | 'restore',
  name: string,
): string {
  const labels = {
    rename: budgetTexts.renameButton,
    up: budgetTexts.moveUpButton,
    down: budgetTexts.moveDownButton,
    archive: texts.archiveButton,
    restore: texts.restoreButton,
  } as const;
  return `${labels[action]}: ${name}`;
}

export function planCellLabel(categoryName: string, monthIndex: number, year: number): string {
  return `${categoryName}, ${budgetTexts.monthLong[monthIndex] ?? ''} ${year}`;
}

export function monthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${budgetTexts.monthLong[Number(m) - 1] ?? ''} ${year ?? ''}`;
}

export function shiftedNote(formattedDate: string): string {
  return `liczone od ${formattedDate}`;
}

export function transactionActionLabel(
  action: 'edit' | 'delete',
  formattedDate: string,
  categoryName: string,
  formattedAmount: string,
): string {
  const prefix = action === 'edit' ? texts.editButton : texts.deleteButton;
  return `${prefix}: ${formattedDate}, ${categoryName}, ${formattedAmount}`;
}

export function contributionsText(formattedAmount: string): string {
  return `${budgetTexts.contributions} ${formattedAmount}`;
}

export function daysText(elapsed: number, total: number): string {
  return `${elapsed} z ${total}`;
}
