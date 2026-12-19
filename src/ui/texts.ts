import type { ValidationCode } from '../domain';

export const DEFAULT_CLASS_COLOR = '#64748b';

export const texts = {
  appTitle: 'Capital',
  loading: 'Wczytywanie…',
  storageUnavailable:
    'Ta przeglądarka nie pozwala zapisywać danych lokalnie (np. w trybie prywatnym). Otwórz Capital w zwykłym oknie.',
  unknownError: 'Coś poszło nie tak. Odśwież stronę.',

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

  editButton: 'Edytuj',
  archiveButton: 'Archiwizuj',
  restoreButton: 'Przywróć',
  saveButton: 'Zapisz',
  cancelButton: 'Anuluj',

  showArchivedLabel: 'Pokaż zarchiwizowane',
  archivedSectionTitle: 'Zarchiwizowane',
  archivedClassesTitle: 'Zarchiwizowane klasy',
  archivedHoldingsTitle: 'Zarchiwizowane pozycje',
  emptyArchived: 'Brak zarchiwizowanych elementów.',

  validation: {
    required: 'To pole jest wymagane.',
    tooLong: 'Tekst jest za długi.',
    invalidColor: 'Wybierz poprawny kolor.',
    fallback: 'Nieprawidłowa wartość.',
  },
} as const;

export function validationMessage(code: ValidationCode): string {
  switch (code) {
    case 'required':
      return texts.validation.required;
    case 'tooLong':
      return texts.validation.tooLong;
    case 'invalidColor':
      return texts.validation.invalidColor;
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
