import { useEffect, useRef, useState, type ChangeEvent, type JSX } from 'react';
import {
  getPersistenceState,
  requestPersistence,
  useCapitalService,
  type ImportPreview,
  type PersistenceState,
} from '../app';
import {
  backupDownloadedText,
  backupIssueMessage,
  backupMoreIssuesText,
  backupPreviewSummary,
  backupPreviewWarning,
  formatLocalDateTime,
  texts,
} from './texts';

const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;
const MAX_DISPLAYED_ISSUES = 10;

function downloadJsonFile(fileName: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

export function BackupScreen(): JSX.Element {
  const service = useCapitalService();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  const [persistenceState, setPersistenceState] = useState<PersistenceState | null>(null);
  const [persistenceDenied, setPersistenceDenied] = useState(false);
  const [persistenceBusy, setPersistenceBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPersistenceState()
      .then((state) => {
        if (!cancelled) {
          setPersistenceState(state);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPersistenceState('unsupported');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRequestPersistence(): Promise<void> {
    setPersistenceBusy(true);
    setPersistenceDenied(false);
    try {
      const next = await requestPersistence();
      setPersistenceState(next);
      if (next !== 'persisted') {
        setPersistenceDenied(true);
      }
    } finally {
      setPersistenceBusy(false);
    }
  }

  function clearFileInput(): void {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleExport(): Promise<void> {
    setBusy(true);
    setCommandError(null);
    setStatusMessage(null);
    try {
      const { fileName, json } = await service.exportBackup();
      downloadJsonFile(fileName, json);
      setStatusMessage(backupDownloadedText(fileName));
    } catch {
      setCommandError(texts.commandError);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    setStatusMessage(null);
    setCommandError(null);
    setImportErrors(null);
    setPreview(null);

    if (!file) {
      return;
    }

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setImportErrors([texts.fileTooLargeError]);
      return;
    }

    setBusy(true);
    try {
      const text = await file.text();
      const result = await service.previewImport(text);
      if (!result.ok) {
        setImportErrors(result.error.map(backupIssueMessage));
      } else {
        setPreview(result.value);
      }
    } catch {
      setCommandError(texts.commandError);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmImport(): Promise<void> {
    if (!preview) {
      return;
    }
    setBusy(true);
    setCommandError(null);
    setStatusMessage(null);
    try {
      await service.importBackup(preview.file);
      setPreview(null);
      setImportErrors(null);
      clearFileInput();
      setStatusMessage(texts.importSuccess);
    } catch {
      setCommandError(texts.commandError);
    } finally {
      setBusy(false);
    }
  }

  function handleCancelImport(): void {
    setPreview(null);
    setImportErrors(null);
    clearFileInput();
  }

  const displayedErrors = importErrors ? importErrors.slice(0, MAX_DISPLAYED_ISSUES) : null;
  const remainingErrorCount =
    importErrors && importErrors.length > MAX_DISPLAYED_ISSUES
      ? importErrors.length - MAX_DISPLAYED_ISSUES
      : 0;

  const previewDate = preview ? formatLocalDateTime(preview.file.exportedAt) : null;

  return (
    <section className="backup-screen" aria-labelledby="backup-screen-title">
      <h2 id="backup-screen-title" className="screen-title">
        {texts.backupTitle}
      </h2>
      <p className="backup-description">{texts.backupDescription}</p>

      {statusMessage ? (
        <p className="status-message backup-status" role="status">
          {statusMessage}
        </p>
      ) : null}

      {commandError ? (
        <p className="status-message status-error" role="alert">
          {commandError}
        </p>
      ) : null}

      <div className="backup-card">
        <h3 className="backup-card-title">{texts.exportSectionTitle}</h3>
        <div className="backup-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void handleExport()}
          >
            {texts.downloadBackupButton}
          </button>
        </div>
      </div>

      <div className="backup-card">
        <h3 className="backup-card-title">{texts.importSectionTitle}</h3>
        <div className="backup-file-field">
          <label htmlFor="backup-file-input" className="field-label">
            {texts.importFileLabel}
          </label>
          <input
            ref={fileInputRef}
            id="backup-file-input"
            type="file"
            accept="application/json,.json"
            disabled={busy}
            onChange={(event) => void handleFileChange(event)}
          />
        </div>

        {displayedErrors ? (
          <div className="backup-alert" role="alert">
            <p className="backup-alert-title">{texts.importErrorTitle}</p>
            <ul className="backup-error-list">
              {displayedErrors.map((message, index) => (
                <li key={`${index}-${message}`}>{message}</li>
              ))}
            </ul>
            {remainingErrorCount > 0 ? (
              <p className="backup-error-more">{backupMoreIssuesText(remainingErrorCount)}</p>
            ) : null}
          </div>
        ) : null}

        {preview ? (
          <div className="backup-preview">
            <p className="backup-preview-summary">
              {backupPreviewSummary(previewDate, preview.incoming)}
            </p>
            <p className="backup-preview-warning">{backupPreviewWarning(preview.current)}</p>
            <div className="backup-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => void handleConfirmImport()}
              >
                {texts.replaceDataButton}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => void handleExport()}
              >
                {texts.downloadCurrentFirstButton}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={handleCancelImport}
              >
                {texts.cancelButton}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {persistenceState !== null ? (
        <div className="backup-card">
          <h3 className="backup-card-title">{texts.persistenceSectionTitle}</h3>
          {persistenceState === 'persisted' ? (
            <p className="backup-description">{texts.persistencePersisted}</p>
          ) : null}
          {persistenceState === 'notPersisted' ? (
            <>
              <p className="backup-description">{texts.persistenceNotPersisted}</p>
              <div className="backup-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={persistenceBusy}
                  onClick={() => void handleRequestPersistence()}
                >
                  {texts.persistenceRequestButton}
                </button>
              </div>
              {persistenceDenied ? (
                <p className="backup-description" role="status">
                  {texts.persistenceDenied}
                </p>
              ) : null}
            </>
          ) : null}
          {persistenceState === 'unsupported' ? (
            <p className="backup-description">{texts.persistenceUnsupported}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
