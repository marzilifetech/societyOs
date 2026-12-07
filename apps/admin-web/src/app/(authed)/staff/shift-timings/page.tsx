'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import {
  Button,
  Card,
  DateField,
  IconButton,
  PageHeader,
  Skeleton,
  Text,
  TextField,
} from '@marzi/ui-web';

import { api } from '@/lib/api';

/**
 * Society-wide shift-timing templates.
 *
 * Stored at `society.config.shiftTemplates` so we avoid a Prisma migration
 * and reuse the existing PATCH /admin/society endpoint (it already shallow-
 * merges any `config` object passed in). Other features (attendance, late-
 * mark logic, staff app's shift screen) can read these via GET /admin/society
 * → config.shiftTemplates once we wire them up — for v1 this page is the
 * single source of truth and nothing else reads it yet.
 *
 * Kept deliberately simple per the user's ask:
 *   - Flat list of cards. Add / remove / edit inline. One Save button.
 *   - Three preset buttons (Morning / Evening / Night) that pre-fill sensible
 *     times so a first-time admin can ship a complete config in three taps.
 *   - Native time inputs (HTML <input type="time">) — no library, no popup,
 *     keyboard-friendly, works on every browser admins will use.
 *   - 24-hour format is what the backend's existing Shift.startTime stores
 *     ("HH:MM" strings — see backend/prisma/schema.prisma).
 */

type ShiftTemplate = {
  id: string;
  name: string;
  startTime: string; // "HH:MM" 24h
  endTime: string;
};

type SocietyConfig = {
  shiftTemplates?: ShiftTemplate[];
  [k: string]: unknown;
};

type Society = {
  id: string;
  name: string;
  config?: SocietyConfig | null;
};

const PRESETS: Array<Omit<ShiftTemplate, 'id'>> = [
  { name: 'Morning', startTime: '06:00', endTime: '14:00' },
  { name: 'Evening', startTime: '14:00', endTime: '22:00' },
  { name: 'Night', startTime: '22:00', endTime: '06:00' },
];

const MAX_TEMPLATES = 6;

function uid(): string {
  // Plenty unique within a settings list; we don't need crypto-grade entropy.
  return `sh_${Math.random().toString(36).slice(2, 9)}`;
}

function isValidHHMM(v: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export default function ShiftTimingsPage() {
  const qc = useQueryClient();

  const { data: society, isLoading } = useQuery<Society>({
    queryKey: ['admin-society-shift-templates'],
    queryFn: () => api.get<Society>('/admin/society'),
  });

  const [rows, setRows] = useState<ShiftTemplate[]>([]);
  const [dirty, setDirty] = useState(false);

  // Hydrate local state once when the society payload arrives. We keep an
  // editable working-copy so the admin can experiment freely without us
  // PATCHing on every keystroke.
  useEffect(() => {
    if (!society) return;
    const templates = society.config?.shiftTemplates ?? [];
    setRows(templates);
    setDirty(false);
  }, [society]);

  const presetsAvailable = useMemo(
    () => PRESETS.filter((p) => !rows.some((r) => r.name.toLowerCase() === p.name.toLowerCase())),
    [rows],
  );

  const updateRow = (id: string, patch: Partial<ShiftTemplate>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setDirty(true);
  };

  const removeRow = (id: string) => {
    setRows((rs) => rs.filter((r) => r.id !== id));
    setDirty(true);
  };

  const addEmpty = () => {
    if (rows.length >= MAX_TEMPLATES) return;
    setRows((rs) => [...rs, { id: uid(), name: '', startTime: '09:00', endTime: '17:00' }]);
    setDirty(true);
  };

  const addPreset = (p: Omit<ShiftTemplate, 'id'>) => {
    if (rows.length >= MAX_TEMPLATES) return;
    setRows((rs) => [...rs, { id: uid(), ...p }]);
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: async (templates: ShiftTemplate[]) => {
      return api.patch('/admin/society', {
        config: { shiftTemplates: templates },
      });
    },
    onSuccess: () => {
      toast.success('Shift timings saved');
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['admin-society-shift-templates'] });
      qc.invalidateQueries({ queryKey: ['admin-society-context'] });
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Could not save shift timings');
    },
  });

  const handleSave = () => {
    // Drop empty/half-filled rows BEFORE validation rather than block on them —
    // the admin may have clicked "Add" by accident and just wants to save what's
    // valid. Anything with a name and two well-formed times survives.
    const cleaned = rows.filter(
      (r) => r.name.trim().length > 0 && isValidHHMM(r.startTime) && isValidHHMM(r.endTime),
    );
    const duplicateNames =
      new Set(cleaned.map((r) => r.name.trim().toLowerCase())).size !== cleaned.length;
    if (duplicateNames) {
      toast.error('Two shifts share the same name — rename one to save.');
      return;
    }
    save.mutate(cleaned);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Shift timings"
        description="The shift windows used for staff attendance and rosters, in 24-hour time."
      />

      {isLoading ? (
        <Skeleton height={120} />
      ) : (
        <div className="flex flex-col gap-4">
          {rows.length === 0 ? (
            <Card variant="flat">
              <Text tone="muted">No shift timings yet. Add a common one below, or your own.</Text>
            </Card>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Shifts">
              {rows.map((row, i) => (
                <li key={row.id}>
                  <ShiftRow
                    row={row}
                    position={i + 1}
                    onChange={(patch) => updateRow(row.id, patch)}
                    onRemove={() => removeRow(row.id)}
                  />
                </li>
              ))}
            </ul>
          )}

          {/* One-tap add for the common shifts; hidden once all three are in. */}
          {presetsAvailable.length > 0 && rows.length < MAX_TEMPLATES ? (
            <div className="flex flex-wrap items-center gap-2">
              <Text variant="label" tone="muted">
                Add a common shift:
              </Text>
              {presetsAvailable.map((p) => (
                <Button
                  key={p.name}
                  size="sm"
                  tone="outline"
                  icon={<Plus />}
                  accessibilityLabel={`Add the ${p.name} shift, ${p.startTime} to ${p.endTime}`}
                  onPress={() => addPreset(p)}
                >
                  {p.name} ({p.startTime}–{p.endTime})
                </Button>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              tone="secondary"
              size="sm"
              icon={<Plus />}
              disabled={rows.length >= MAX_TEMPLATES}
              onPress={addEmpty}
            >
              Add your own shift
            </Button>
            {rows.length >= MAX_TEMPLATES ? (
              <Text variant="caption" tone="muted">
                At most {MAX_TEMPLATES} shifts.
              </Text>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Text variant="caption" tone="muted" aria-live="polite">
              {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
            </Text>
            <Button loading={save.isPending} disabled={!dirty} onPress={handleSave}>
              Save shift timings
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ShiftRow({
  row,
  position,
  onChange,
  onRemove,
}: {
  row: ShiftTemplate;
  position: number;
  onChange: (patch: Partial<ShiftTemplate>) => void;
  onRemove: () => void;
}) {
  return (
    <Card padding="sm">
      <div className="flex flex-wrap items-end gap-4">
        <TextField
          className="min-w-48 flex-[2]"
          label="Shift name"
          value={row.name}
          onChangeText={(name) => onChange({ name })}
          placeholder="Morning"
          maxLength={40}
        />
        <DateField
          className="min-w-36 flex-1"
          label="Starts"
          mode="time"
          value={row.startTime}
          onChangeText={(startTime) => onChange({ startTime })}
        />
        <DateField
          className="min-w-36 flex-1"
          label="Ends"
          mode="time"
          value={row.endTime}
          onChangeText={(endTime) => onChange({ endTime })}
        />
        <IconButton
          icon={<Trash2 />}
          tone="destructive"
          accessibilityLabel={`Remove ${row.name.trim() || `shift ${position}`}`}
          onPress={onRemove}
        />
      </div>
    </Card>
  );
}
