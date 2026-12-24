import type { RawCell } from './types';

/** Separator z pierwszego niepustego wiersza poza cudzysłowami: więcej `;` niż `,` → `;`. */
function detectSeparator(text: string): ';' | ',' {
  let semicolons = 0;
  let commas = 0;
  let quoted = false;
  let seenContent = false;
  for (const ch of text) {
    if (ch === '"') {
      quoted = !quoted;
      seenContent = true;
    } else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (seenContent) {
        break;
      }
    } else if (!quoted && ch === ';') {
      semicolons++;
      seenContent = true;
    } else if (!quoted && ch === ',') {
      commas++;
      seenContent = true;
    } else if (ch.trim() !== '') {
      seenContent = true;
    }
  }
  return semicolons > commas ? ';' : ',';
}

/**
 * CSV (podzbiór RFC 4180): pola w cudzysłowie, `""` jako cudzysłów, CRLF/LF, BOM pomijany.
 * Bez `separator` wybierany jest `;` albo `,`; tabele ze schowka podają tabulator.
 * Każda komórka to tekst albo null (puste pole); liczby i daty interpretuje T19.
 */
export function parseCsv(input: string, fixedSeparator?: '\t'): RawCell[][] {
  const text = input.startsWith('\uFEFF') ? input.slice(1) : input;
  if (text.trim() === '') {
    return [];
  }
  const separator = fixedSeparator ?? detectSeparator(text);
  const rows: RawCell[][] = [];
  let row: RawCell[] = [];
  let field = '';
  let quoted = false;
  let fieldWasQuoted = false;

  const endField = () => {
    row.push(field === '' && !fieldWasQuoted ? null : field);
    field = '';
    fieldWasQuoted = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
      fieldWasQuoted = true;
    } else if (ch === separator) {
      endField();
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      endRow();
    } else {
      field += ch;
    }
  }
  if (field !== '' || fieldWasQuoted || row.length > 0) {
    endRow();
  }

  // Puste wiersze na początku i w środku zostają (numeracja jak w pliku); usuwamy tylko końcowe.
  const isBlank = (r: RawCell[]) => r.every((cell) => cell === null);
  let end = rows.length;
  while (end > 0 && isBlank(rows[end - 1]!)) {
    end--;
  }
  return rows.slice(0, end);
}
