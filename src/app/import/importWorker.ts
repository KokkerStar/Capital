/// <reference lib="webworker" />
import { parseWorkbookBytes } from './parseWorkbook';

export interface ImportWorkerRequest {
  bytes: ArrayBuffer;
  fileName: string;
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
  const { bytes, fileName } = event.data;
  void parseWorkbookBytes(bytes, fileName)
    .catch(() => ({ ok: false as const, error: 'unreadable' as const }))
    .then((result) => {
      scope.postMessage(result);
      scope.close();
    });
};
