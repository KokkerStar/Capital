import {
  err,
  importSourceOf,
  MAX_IMPORT_BYTES,
  type ImportParseError,
  type RawWorkbook,
  type Result,
} from '../../domain';
import type { ImportWorkerRequest } from './importWorker';

/**
 * Odczyt wybranego pliku importu w osobnym Web Workerze (T18). Nic nie zapisuje;
 * mapowanie i walidację robi T19.
 */
export async function parseImportFile(file: File): Promise<Result<RawWorkbook, ImportParseError>> {
  if (!importSourceOf(file.name)) {
    return err('unsupportedType');
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return err('tooLarge');
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    return err('unreadable');
  }

  return new Promise((resolve) => {
    const worker = new Worker(new URL('./importWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<Result<RawWorkbook, ImportParseError>>) => {
      resolve(event.data);
      worker.terminate();
    };
    worker.onerror = () => {
      resolve(err('unreadable'));
      worker.terminate();
    };
    const request: ImportWorkerRequest = { bytes, fileName: file.name };
    worker.postMessage(request, [bytes]);
  });
}
