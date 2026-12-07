'use client';

import { Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';

import { Banner, Button, Dialog, Text, TextLink, showToast } from '@marzi/ui-web';

import { downloadAdminFile } from '@/lib/api';

type RowError = { row: number; reason: string };
type Preview = { valid?: unknown[]; errors?: RowError[] };
type Result = { errors?: RowError[] };

export type ImportCsvDialogProps<P extends Preview, R extends Result> = {
  open: boolean;
  onClose: () => void;
  /** Checks the file and writes nothing. */
  onPreview: (csv: string) => Promise<P>;
  onImport: (csv: string) => Promise<R>;
  title: string;
  description: string;
  /** What one row is, and its columns: "One row per flat, with these columns: …". */
  columns: string;
  template: { path: string; filename: string };
  /** The confirm button: "Add 3 flats". */
  addLabel: (count: number) => string;
  previewSummary: (preview: P) => string;
  outcome: (result: R) => string;
};

type Step<P, R> =
  | { kind: 'choose' }
  | { kind: 'preview'; csv: string; preview: P }
  | { kind: 'done'; result: R };

/** Problem rows, numbered as in the spreadsheet, at most a screenful. */
function RowErrors({ errors }: { errors: { row: number; reason: string }[] }) {
  if (!errors.length) return null;
  return (
    <ul className="m-0 flex max-h-40 list-none flex-col gap-1 overflow-y-auto rounded-control border border-tone-danger-border bg-tone-danger p-3">
      {errors.map((e) => (
        <li key={`${e.row}-${e.reason}`}>
          <Text as="span" variant="caption" className="text-tone-danger-ink">
            Row {e.row}: {e.reason}
          </Text>
        </li>
      ))}
    </ul>
  );
}

/**
 * Add many records from a spreadsheet: choose the file, see what would
 * happen, then confirm. Nothing is written until the last step.
 */
export function ImportCsvDialog<P extends Preview, R extends Result>({
  open,
  onClose,
  onPreview,
  onImport,
  title,
  description,
  columns,
  template,
  addLabel,
  previewSummary,
  outcome,
}: ImportCsvDialogProps<P, R>) {
  const [step, setStep] = useState<Step<P, R>>({ kind: 'choose' });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const close = () => {
    setStep({ kind: 'choose' });
    onClose();
  };

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    // Cleared so choosing the same file again still fires a change.
    input.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const csv = await file.text();
      setStep({ kind: 'preview', csv, preview: await onPreview(csv) });
    } catch (err) {
      showToast({ tone: 'danger', message: (err as Error).message || 'Could not read that file.' });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(csv: string) {
    setBusy(true);
    try {
      setStep({ kind: 'done', result: await onImport(csv) });
    } catch (err) {
      showToast({ tone: 'danger', message: (err as Error).message || 'The import failed.' });
    } finally {
      setBusy(false);
    }
  }

  let footer;
  let body;
  if (step.kind === 'done') {
    footer = (
      <>
        <Button onPress={close}>Done</Button>
        <Button tone="outline" onPress={() => setStep({ kind: 'choose' })}>
          Import another file
        </Button>
      </>
    );
    body = (
      <div className="flex flex-col gap-3">
        <Banner tone="success" title={outcome(step.result)} />
        <RowErrors errors={step.result.errors ?? []} />
      </div>
    );
  } else if (step.kind === 'preview') {
    const ready = step.preview.valid?.length ?? 0;
    footer = (
      <>
        <Button onPress={() => confirm(step.csv)} disabled={!ready || busy} loading={busy}>
          {ready ? addLabel(ready) : 'Nothing to add'}
        </Button>
        <Button tone="outline" onPress={() => setStep({ kind: 'choose' })}>
          Choose another file
        </Button>
      </>
    );
    body = (
      <div className="flex flex-col gap-3">
        <Banner
          tone={step.preview.errors?.length ? 'warning' : 'info'}
          title={previewSummary(step.preview)}
          body="Rows with a problem are left out; fix them in the file and import it again."
        />
        <RowErrors errors={step.preview.errors ?? []} />
      </div>
    );
  } else {
    footer = (
      <Button tone="outline" onPress={close}>
        Cancel
      </Button>
    );
    body = (
      <div className="flex flex-col gap-4">
        <Text variant="body" tone="muted">
          {columns}{' '}
          <TextLink
            onPress={() =>
              downloadAdminFile(template.path, template.filename).catch((e: Error) =>
                showToast({ tone: 'danger', message: e.message }),
              )
            }
          >
            Download the template
          </TextLink>
        </Text>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFile}
        />
        <Button
          tone="outline"
          size="lg"
          icon={<Upload aria-hidden="true" className="size-5" />}
          loading={busy}
          onPress={() => fileRef.current?.click()}
        >
          {busy ? 'Checking the file…' : 'Choose a CSV file'}
        </Button>
        <Text variant="caption" tone="muted">
          Nothing is added until you have seen what the file contains.
        </Text>
      </div>
    );
  }

  return (
    <Dialog open={open} onClose={close} title={title} description={description} footer={footer}>
      {body}
    </Dialog>
  );
}
