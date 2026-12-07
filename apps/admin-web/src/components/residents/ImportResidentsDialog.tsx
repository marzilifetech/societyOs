'use client';

import { ImportCsvDialog } from '@/components/admin/ImportCsvDialog';
import { plural } from '@/lib/display';
import {
  importOutcome,
  importPreviewSummary,
  type ImportPreview,
  type ImportResult,
} from '@/lib/residents';

/** Add many residents from a spreadsheet; see ImportCsvDialog. */
export function ImportResidentsDialog(props: {
  open: boolean;
  onClose: () => void;
  onPreview: (csv: string) => Promise<ImportPreview>;
  onImport: (csv: string) => Promise<ImportResult>;
}) {
  return (
    <ImportCsvDialog
      {...props}
      title="Import residents"
      description="Add many residents at once from a spreadsheet saved as CSV."
      columns="One row per person, with these columns: name, phone, email, block, flatNumber, type, dateOfBirth."
      template={{
        path: '/admin/residents/import/template',
        filename: 'residents-import-template.csv',
      }}
      addLabel={(n) => `Add ${plural(n, 'resident')}`}
      previewSummary={importPreviewSummary}
      outcome={importOutcome}
    />
  );
}
