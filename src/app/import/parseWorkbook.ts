import readXlsxFile from 'read-excel-file/web-worker';
import {
  err,
  importSourceOf,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  ok,
  parseCsv,
  trimRows,
  type ImportParseError,
  type RawCell,
  type RawSheet,
  type RawWorkbook,
  type Result,
} from '../../domain';

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** Data z komórki Excela → ISO z części UTC (biblioteka zwraca północ UTC). */
function toIsoDate(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function toRawCell(value: unknown): RawCell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : toIsoDate(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1250').decode(bytes);
  }
}

function baseName(fileName: string): string {
  const name = fileName.split(/[/\\]/).pop() ?? fileName;
  return name.replace(/\.[^.]+$/, '');
}

async function readSheets(
  source: 'xlsx' | 'csv',
  bytes: ArrayBuffer,
  fileName: string,
): Promise<RawSheet[]> {
  if (source === 'csv') {
    return [{ name: baseName(fileName), rows: trimRows(parseCsv(decodeText(bytes))) }];
  }
  const sheets = await readXlsxFile(bytes);
  return sheets.map((sheet) => ({
    name: sheet.sheet,
    rows: trimRows(sheet.data.map((row) => row.map(toRawCell))),
  }));
}

/** Odczyt pliku importu do surowych arkuszy (T18). Nic nie zapisuje. */
export async function parseWorkbookBytes(
  bytes: ArrayBuffer,
  fileName: string,
): Promise<Result<RawWorkbook, ImportParseError>> {
  const source = importSourceOf(fileName);
  if (!source) {
    return err('unsupportedType');
  }
  if (bytes.byteLength > MAX_IMPORT_BYTES) {
    return err('tooLarge');
  }

  let sheets: RawSheet[];
  try {
    sheets = await readSheets(source, bytes, fileName);
  } catch {
    return err('unreadable');
  }

  if (sheets.some((sheet) => sheet.rows.length > MAX_IMPORT_ROWS)) {
    return err('tooLarge');
  }
  if (!sheets.some((sheet) => sheet.rows.length > 0)) {
    return err('empty');
  }
  return ok({ source, fileName, sheets });
}
