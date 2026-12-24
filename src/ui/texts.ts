import {
  pluralPl,
  type ActualPlanSource,
  type BudgetKind,
  type BudgetValidationCode,
  type AmountParseError,
  type BackupCounts,
  type BackupIssue,
  type ImportField,
  type ImportIssueCode,
  type ImportParseError,
  type IsoMonth,
  type PlanImportIssue,
  type PlanImportIssueCode,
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
  themeLabel: 'Motyw',
  themeLight: 'Motyw jasny',
  themeDark: 'Motyw ciemny',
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
  capitalHistoryTitle: 'Kapitał w czasie',
  capitalHistoryHint: 'Wykres pojawi się, gdy dodasz wyceny z co najmniej dwóch różnych dni.',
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
  holdingValueLabel: 'Wartość (PLN)',
  holdingValuePlaceholder: 'Opcjonalnie, na dziś',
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
  closeButton: 'Zamknij',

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
  delete: texts.deleteButton,
} as const;

const KIND_LABELS = {
  class: 'klasę',
  holding: 'pozycję',
} as const;

export function itemLabel(
  action: 'edit' | 'archive' | 'restore' | 'delete',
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
  planMonthLabel: 'Miesiąc planu',
  planRangeLabel: 'Zakres planu',
  planRangeMonth: 'Miesiąc',
  planRangeYear: 'Cały rok',
  planModeLabel: 'Tryb planu',
  planModeView: 'Podgląd',
  planModeEdit: 'Edycja',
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
  linkNone: 'Bez powiązania',
  linkActionLabel: 'Powiąż z kapitałem',
  linkLabel: 'Powiązanie z kapitałem',
  linkNoneOption: 'Brak',
  linkClassesGroup: 'Klasy',
  linkHoldingsGroup: 'Pozycje',
  linkError: 'Wybierz aktywną klasę lub pozycję.',
  contributions: 'Wpłaty z budżetu:',
  tabDashboard: 'Pulpit',
  dashPeriodLabel: 'Okres',
  dashWholeYear: 'Cały rok',
  dashYearLabel: 'Rok pulpitu',
  dashKpiLabel: 'Podsumowanie okresu',
  dashOfPlan: 'z planu',
  dashBalance: 'Saldo okresu',
  dashSavingsRate: 'Stopa oszczędności',
  dashNoValue: '—',
  dashColCategory: 'Kategoria',
  dashColTracked: 'Wykonanie',
  dashColToPlan: 'Do planu',
  dashNoPlan: 'bez planu',
  dashOfPlanSuffix: 'planu',
  dashOfAmount: 'z',
  dashCapitalTitle: 'Kapitał',
  dashOther: 'Pozostałe',
  dashMonthsTitle: 'Wykonanie i plan w',
  dashMonthsLegend: 'Jasny słupek to plan, pełny to wykonanie.',
  dashMainMonthsTitle: 'Budżet: wykonanie i plan w',
  dashMainCategoriesTitle: 'Budżet: kategorie w',
  dashColMonth: 'Miesiąc',
  dashPlan: 'Plan',
  dashCategoriesTitle: 'Kategorie',
  dashCategoriesPlanNote: 'Podział planu. Po pierwszej transakcji pojawi się tu wykonanie.',
  dashCategoriesSwitch: 'Rodzaj na wykresie',
  dashTotal: 'Razem',
  dashEmptySection: 'Brak danych w tym okresie.',
  dashNoCategories: 'Dodaj kategorie w zakładce Kategorie, aby zobaczyć pulpit.',
  settingsLegend: 'Ustawienia budżetu',
  startYearLabel: 'Rok startowy',
  startYearHint: 'Budżet zaczyna się od tego roku. Wcześniejsze dane zostają zapisane, ale ukryte.',
  shiftLegend: 'Późne wpływy',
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
  action: 'rename' | 'up' | 'down' | 'archive' | 'restore' | 'delete',
  name: string,
): string {
  const labels = {
    rename: budgetTexts.renameButton,
    up: budgetTexts.moveUpButton,
    down: budgetTexts.moveDownButton,
    archive: texts.archiveButton,
    restore: texts.restoreButton,
    delete: texts.deleteButton,
  } as const;
  return `${labels[action]}: ${name}`;
}

export function planCellLabel(categoryName: string, monthIndex: number, year: number): string {
  return `${categoryName}, ${budgetTexts.monthLong[monthIndex] ?? ''} ${year}`;
}

const TRANSACTION_ACC = { one: 'transakcję', few: 'transakcje', many: 'transakcji' } as const;
const VALUATION_ACC = { one: 'wycenę', few: 'wyceny', many: 'wycen' } as const;
const HOLDING_ACC = { one: 'pozycję', few: 'pozycje', many: 'pozycji' } as const;
const LINKED_CATEGORY_FORMS = {
  one: 'kategorią oszczędności',
  few: 'kategoriami oszczędności',
  many: 'kategoriami oszczędności',
} as const;

export function deleteQuestion(name: string, planEntries = 0): string {
  const plan = planEntries > 0 ? ` Usunie też ${pluralPl(planEntries, PLAN_ENTRY_FORMS)}.` : '';
  return `Usunąć „${name}”? Tej operacji nie można cofnąć.${plan}`;
}

function inUseText(history: string | null, linkedCategories: number): string {
  const link =
    linkedCategories > 0
      ? `jest powiązana z ${pluralPl(linkedCategories, LINKED_CATEGORY_FORMS)}`
      : null;
  const reasons = [history, link].filter((reason) => reason !== null).join(' i ');
  return `${reasons.charAt(0).toUpperCase()}${reasons.slice(1)}, więc nie można jej usunąć bez utraty historii.`;
}

export function categoryInUseText(transactions: number): string {
  return inUseText(`ma ${pluralPl(transactions, TRANSACTION_ACC)}`, 0);
}

export function holdingInUseText(usage: { valuations: number; linkedCategories: number }): string {
  const history = usage.valuations > 0 ? `ma ${pluralPl(usage.valuations, VALUATION_ACC)}` : null;
  return inUseText(history, usage.linkedCategories);
}

/** Pozycje liczone razem z archiwalnymi, więc klasa może wyglądać na pustą. */
export function assetClassInUseText(usage: { holdings: number; linkedCategories: number }): string {
  const history =
    usage.holdings > 0 ? `ma ${pluralPl(usage.holdings, HOLDING_ACC)} (razem z archiwum)` : null;
  return inUseText(history, usage.linkedCategories);
}

export function planTitle(year: number): string {
  return `${budgetTexts.tabPlan} ${year}`;
}

export function planMonthTitle(month: string): string {
  return `${budgetTexts.tabPlan}: ${monthLabel(month)}`;
}

/** Nazwa przewijanego kontenera tabeli, inna niż nazwa samej tabeli. */
export function tableRegionLabel(title: string): string {
  return `Tabela: ${title}`;
}

export function monthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${budgetTexts.monthLong[Number(m) - 1] ?? ''} ${year ?? ''}`;
}

export function beforeStartYearText(year: string): string {
  return `Data sprzed roku startowego (${year}). Rok zmienisz w Ustawieniach.`;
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

/** Twarde spacje: na telefonie tekst łamie się między częściami, nie w środku. */
export function periodNoteText(savingsRate: string, elapsed: number, total: number): string {
  return `${budgetTexts.dashSavingsRate} ${savingsRate} · minęło\u00a0${elapsed}\u00a0z\u00a0${total}\u00a0dni`;
}

const ROW_FORMS = { one: 'wiersz', few: 'wiersze', many: 'wierszy' } as const;

export const importTexts = {
  tab: 'Import',
  title: 'Import z Excela lub CSV',
  intro:
    'Wczytasz listę transakcji albo plan roczny. Plik zostaje w tej przeglądarce, a przed zapisem aplikacja pobierze kopię zapasową.',
  fileLabel: 'Plik .xlsx lub .csv',
  reading: 'Odczytywanie pliku…',
  sheetLabel: 'Arkusz',
  columnsTitle: 'Kolumny',
  headerRowLabel: 'Wiersz nagłówka',
  fieldLabels: {
    date: 'Data',
    kind: 'Rodzaj',
    category: 'Kategoria',
    amount: 'Kwota',
    details: 'Opis (opcjonalnie)',
  } as Record<ImportField, string>,
  issueFieldLabels: {
    date: 'Data',
    kind: 'Rodzaj',
    category: 'Kategoria',
    amount: 'Kwota',
    details: 'Opis',
  } as Record<ImportField, string>,
  noColumn: '— brak —',
  mappingIncomplete: 'Wskaż kolumny daty, rodzaju, kategorii i kwoty, każdą w innej kolumnie.',
  categoriesTitle: 'Kategorie',
  categoryKindHeader: 'Rodzaj',
  categoryNameHeader: 'Nazwa w pliku',
  categoryRowsHeader: 'Wiersze',
  categoryActionHeader: 'Co zrobić',
  createOption: 'Utwórz nową',
  skipOption: 'Pomiń wiersze',
  noCategories: 'Brak kategorii z poprawnym rodzajem.',
  reportTitle: 'Raport',
  countDataRows: 'Wiersze z danymi',
  countValid: 'Poprawne',
  countInvalid: 'Z błędami',
  countSkipped: 'Pominięte',
  countDuplicates: 'Duplikaty',
  issuesTitle: 'Błędy w pliku',
  absoluteLabel: 'Zamień kwoty ujemne na dodatnie',
  staleCategories:
    'Kategorie zmieniły się od podglądu. Sprawdź dopasowanie kategorii i spróbuj ponownie.',
  commitError: 'Nie udało się zapisać importu. Dane nie zostały zmienione.',
  batchesTitle: 'Wykonane importy',
  batchesEmpty: 'Nie ma jeszcze żadnych importów.',
  undoButton: 'Cofnij import',
  undoConfirmButton: 'Tak, cofnij',
  undoCancelButton: 'Anuluj',
  undoNotFound: 'Tego importu już nie ma.',
  parseErrors: {
    unsupportedType: 'Wybierz plik .xlsx albo .csv.',
    tooLarge: 'Plik jest większy niż 10 MB.',
    unreadable: 'Nie udało się odczytać pliku. Sprawdź, czy nie jest uszkodzony.',
    empty: 'Plik nie zawiera danych.',
  } as Record<ImportParseError, string>,
  issueCodes: {
    required: 'brak wartości',
    invalidDate: 'nieprawidłowa data',
    invalidKind: 'nieznany rodzaj (wpływ, wydatek albo oszczędność)',
    invalidAmount: 'nieprawidłowa kwota',
    mustBePositive: 'musi być większa od zera',
    tooLong: 'za długi tekst',
  } as Record<ImportIssueCode, string>,
};

export const planImportTexts = {
  targetLabel: 'Co importujesz',
  targetTransactions: 'Transakcje',
  targetPlan: 'Plan roczny',
  title: 'Podgląd planu',
  yearLabel: 'Rok planu',
  yearAssumed: 'W tabeli nie ma roku, więc wybierz go tutaj.',
  tableLabel: 'Plan do zaimportowania',
  categoryHeader: 'Kategoria',
  totalHeader: 'Suma roku',
  statusNew: 'nowa kategoria',
  statusExisting: 'już w aplikacji',
  skipEmpty: 'Pomiń kategorie bez kwot w tym roku',
  issuesNote: 'Te pozycje zostaną pominięte:',
  nothing: 'W tym roku nie ma nic do zaimportowania.',
  keepNote: 'Puste komórki nie zmieniają planu w aplikacji.',
  undoNote:
    'Tego importu nie cofa przycisk. Poprzedni stan przywrócisz z pobranej kopii zapasowej.',
  issueCodes: {
    missingName: 'kwoty bez nazwy kategorii',
    tooLong: 'za długa nazwa kategorii',
    invalidAmount: 'nieprawidłowa kwota',
    negative: 'kwota ujemna',
  } as Record<PlanImportIssueCode, string>,
};

export const planPasteTexts = {
  title: 'Wklej plan z dowolnej tabeli',
  intro:
    'W Excelu albo Arkuszach Google zaznacz nazwy kategorii razem z kwotami, skopiuj (Ctrl+C) i wklej poniżej (Ctrl+V). Wiersz z miesiącami możesz skopiować albo pominąć.',
  fieldLabel: 'Skopiowana tabela',
  kindLabel: 'Co to za kategorie',
  firstMonthLabel: 'Miesiąc pierwszej kolumny z kwotami',
  notRecognized:
    'Nie widzę tu tabeli z kategoriami. Skopiuj same komórki: nazwy w jednej kolumnie, a kwoty w następnych.',
};

const AMOUNT_FORMS = { one: 'kwotę', few: 'kwoty', many: 'kwot' } as const;

export function planImportIssueText(issue: PlanImportIssue): string {
  const month = issue.month ? `, ${monthLabel(issue.month)}` : '';
  return `Wiersz ${issue.row}${month}: ${planImportTexts.issueCodes[issue.code]}`;
}

export function planImportButton(entries: number, year: number): string {
  return `Importuj ${pluralPl(entries, AMOUNT_FORMS)} do planu ${year}`;
}

export function planImportReplaceText(count: number): string {
  return `Zastąpi ${pluralPl(count, AMOUNT_FORMS)} wpisane już w aplikacji.`;
}

export function planImportSuccessText(
  year: number,
  entries: number,
  categories: number,
  backup: string,
): string {
  return `Zapisano plan ${year}: ${pluralPl(entries, AMOUNT_FORMS)}, nowe kategorie: ${categories}. Zobaczysz go w zakładce Plan. Kopia zapasowa: ${backup}.`;
}

export function importIssueText(row: number, field: ImportField, code: ImportIssueCode): string {
  return `Wiersz ${row}: ${importTexts.issueFieldLabels[field]}: ${importTexts.issueCodes[code]}`;
}

export function importMoreIssuesText(count: number): string {
  return `…i jeszcze ${pluralPl(count, PROBLEM_FORMS)}`;
}

export const planProposalTexts = {
  intro: 'Podaj, o ile procent zmienić kwoty. Minus zmniejsza kwoty, np. -5.',
  ratesLegend: 'Zmiana w %',
  rateHeader: 'Zmiana %',
  categoryHint: 'Puste pole przy kategorii oznacza procent całej grupy.',
  noSource: 'brak kwot',
  sourceLabel: 'Podstawa propozycji',
  sourcePlan: 'Plan',
  sourceActual: 'Wykonanie',
  actualUnavailable:
    'Propozycję z wykonania zobaczysz, gdy zakończy się pierwszy miesiąc z transakcjami.',
  invalidRate: 'Wpisz procent od -100 do 1000, np. 3,5.',
  outOfRange: 'Kwoty po zmianie są za duże. Zmniejsz procent.',
  nothing: 'Nie ma nowych kwot do zapisania.',
  saveError: 'Nie udało się zapisać planu. Nic się nie zmieniło, spróbuj ponownie.',
};

export function planProposalTitle(year: number): string {
  return `Propozycja planu na ${year}`;
}

export function planProposalOpenButton(year: number): string {
  return `Zaproponuj plan na ${year}`;
}

export function planProposalSaveButton(year: number): string {
  return `Zapisz plan na ${year}`;
}

export function planProposalSourceText(year: number, amount: string): string {
  return `${year}: ${amount}`;
}

/** Nazwy miesięcy; trzy i więcej kolejnych jako zakres, np. „styczeń–maj, lipiec”. */
export function monthRangesText(months: readonly IsoMonth[]): string {
  const runs: number[][] = [];
  for (const index of months.map((month) => Number(month.slice(5, 7)) - 1)) {
    const run = runs.at(-1);
    if (run && run.at(-1) === index - 1) {
      run.push(index);
    } else {
      runs.push([index]);
    }
  }
  const name = (index: number) => budgetTexts.monthLong[index]!;
  return runs
    .map((run) =>
      run.length > 2 ? `${name(run[0]!)}–${name(run.at(-1)!)}` : run.map(name).join(', '),
    )
    .join(', ');
}

/** Skąd pochodzą kwoty poszczególnych miesięcy przy propozycji z wykonania. */
export function planProposalActualLines(source: ActualPlanSource): string[] {
  const { actualMonths, planMonths, emptyMonths } = source;
  return [
    `Z wykonania: ${monthRangesText(actualMonths)}.`,
    ...(planMonths.length > 0
      ? [`Z planu, bo miesiąc trwa lub nie ma transakcji: ${monthRangesText(planMonths)}.`]
      : []),
    ...(emptyMonths.length > 0
      ? [`Bez wykonania i planu, zostaną puste: ${monthRangesText(emptyMonths)}.`]
      : []),
  ];
}

export function planProposalRateLabel(name: string): string {
  return `${name}, zmiana w %`;
}

export function planProposalReplaceLabel(year: number, count: number): string {
  return `Zastąp kwoty już wpisane w ${year} (${count})`;
}

export function planProposalReplaceHint(replace: boolean): string {
  return replace
    ? 'Przed zapisem pobierze się kopia zapasowa.'
    : 'Bez zaznaczenia te kwoty zostaną, a propozycja wypełni tylko puste miesiące.';
}

export function planProposalArchivedText(count: number): string {
  return `Pominięte kategorie z archiwum: ${count}.`;
}

export function planProposalDeficitText(monthIndexes: readonly number[]): string {
  const names = monthIndexes.map((index) => budgetTexts.monthLong[index]).join(', ');
  return `Wydatki i oszczędności są większe niż wpływy: ${names}.`;
}

export function planProposalSavedText(year: number, entries: number): string {
  return `Zapisano plan na ${year}: ${pluralPl(entries, AMOUNT_FORMS)}.`;
}

export function importSkipDuplicatesLabel(count: number): string {
  return `Pomiń duplikaty istniejących transakcji (${count})`;
}

export function importCommitButton(count: number): string {
  return `Importuj ${pluralPl(count, TRANSACTION_FORMS)}`;
}

export function importInvalidNote(count: number): string {
  return `${pluralPl(count, ROW_FORMS)} z błędami zostanie pominiętych.`;
}

export function importSuccessText(
  transactions: number,
  categories: number,
  backup: string,
): string {
  return `Zaimportowano: ${pluralPl(transactions, TRANSACTION_FORMS)}, nowe kategorie: ${categories}. Kopia zapasowa: ${backup}.`;
}

export function importBatchSummary(transactions: number, categories: number): string {
  return `${pluralPl(transactions, TRANSACTION_FORMS)}, nowe kategorie: ${categories}`;
}

export function importBatchBackupText(backupRef: string): string {
  return `Kopia przed importem: ${backupRef}`;
}

export function importUndoConfirmText(transactions: number): string {
  return `Usunie ${pluralPl(transactions, TRANSACTION_FORMS)} z tej paczki, także te zmienione później ręcznie. Kategorie używane poza paczką zostaną.`;
}

export function importUndoneText(transactions: number, categories: number, kept: number): string {
  const keptText = kept > 0 ? ` Zostawiono kategorie używane poza paczką: ${kept}.` : '';
  return `Cofnięto import: usunięto ${pluralPl(transactions, TRANSACTION_FORMS)} i kategorie: ${categories}.${keptText}`;
}

export function importUndoLabel(fileName: string, formattedDate: string): string {
  return `Cofnij import ${fileName} z ${formattedDate}`;
}
