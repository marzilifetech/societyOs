import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useCallback, useRef, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { localDateString, localTimeString, parseLocalDate } from '@marzi/ui-core';

import { Button } from './Button';
import { Text as DsText } from './Text';
import { useDesignSystem, useTokens } from './useTokens';

export type DateFieldMode = 'date' | 'time' | 'datetime';

/**
 * gray-500 — the leading glyph's colour in both apps today. Transitional: it
 * belongs in the semantic palette, and `muted-foreground` (#666666) is the
 * nearest token, but swapping it is a pixel change. So it stays explicit here,
 * one literal in one place, and the apps' shims override it. Deleted when the
 * shade is reconciled.
 */
// eslint-disable-next-line no-restricted-syntax -- this IS the token's stand-in, see above
const DEFAULT_ICON_COLOR = '#6B7280';

export type DateFieldProps = {
  label?: string;
  /** YYYY-MM-DD (mode='date'), an ISO string, or HH:MM (with timeAsHHMM). */
  value: string | null;
  onChange: (next: string) => void;
  mode?: DateFieldMode;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  /** Store the result as 'HH:MM' (24h) — useful for medication reminders. */
  timeAsHHMM?: boolean;
  /**
   * Transitional. The two apps shipped slightly different surface shades and
   * neither should move during the extraction — see the note at the foot.
   */
  surfaceClassName?: string;
  /** Transitional, same reason: the leading glyph's colour. */
  iconColor?: string;
  /**
   * `legacy` (default) keeps each app's shipped shade, pixel for pixel.
   * `system` draws from the design system — the same label, edge, surface and
   * error treatment as `TextField`, in light and dark — and is what a screen
   * migrated to the design system passes. The surface props are ignored.
   */
  appearance?: 'legacy' | 'system';
  /** System appearance only: what is wrong, in words. Turns the edge destructive. */
  error?: string | null;
  /** System appearance only: a line of help under the field. */
  hint?: string | null;
};

/** resident-app's shade. staff-app's shim passes its own. */
export const DEFAULT_SURFACE_CLASSNAME =
  'flex-row items-center rounded-xl border border-gray-200 bg-gray-100';

function formatDisplay(value: string | null, mode: DateFieldMode, timeAsHHMM?: boolean): string {
  if (!value) return '';

  if (mode === 'time') {
    if (timeAsHHMM) return value;
    const d = new Date(value);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }

  if (mode === 'date') {
    const d = parseLocalDate(value);
    // parseLocalDate returns null for a well-formed string that is not a real
    // date, so a malformed API value renders as the placeholder rather than as
    // a confidently wrong day. See @marzi/ui-core's date.test.ts.
    if (!d) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/**
 * Cross-platform date/time picker button. Replaces free-text date inputs.
 *
 * On confirm:
 *   mode='date'      → the picked LOCAL calendar date as YYYY-MM-DD. Not an
 *                      ISO timestamp: local midnight in IST is the PREVIOUS
 *                      day in UTC, so `toISOString()` would move every date
 *                      picked before 05:30 back a day.
 *   mode='datetime'  → an ISO string.
 *   mode='time'      → an ISO string, or HH:MM with `timeAsHHMM`.
 *
 * ── Android has no native 'datetime' picker ──────────────────────────────────
 * Passing `mode="datetime"` to @react-native-community/datetimepicker on
 * Android shows a DATE picker and nothing else, so the time the user thought
 * they set is silently dropped. The fix is to chain two dialogs — date, then
 * time — and combine the results, which is what `androidStage` and
 * `androidDatePart` do. The `setTimeout(…, 0)` is needed because the second
 * dialog cannot open until the first has finished dismissing.
 *
 * resident-app had this; staff-app did not. staff-app only ever used
 * `mode='date'`, so the bug was latent there rather than live — but it would
 * have appeared the first time anyone reached for a datetime.
 *
 * ── Migration note: why `surfaceClassName` is a prop ─────────────────────────
 * The two copies differed by 106 lines, nearly all of it this Android chain and
 * the date-helper call sites. The only VISUAL difference was one class string:
 * staff-app's `bg-gray-50 border-gray-100` against resident-app's
 * `bg-gray-100 border-gray-200`. So the surface comes in as a prop, each app's
 * shim passes what it shipped, and the extraction moves no pixels. Unifying the
 * shade later is a two-line, reviewable change.
 */
export function DateField({
  label,
  value,
  onChange,
  mode = 'date',
  placeholder,
  minimumDate,
  maximumDate,
  timeAsHHMM,
  surfaceClassName = DEFAULT_SURFACE_CLASSNAME,
  iconColor,
  appearance = 'legacy',
  error,
  hint,
}: DateFieldProps) {
  const t = useTokens();
  const ds = useDesignSystem();
  const [show, setShow] = useState(false);
  const [androidStage, setAndroidStage] = useState<'date' | 'time'>('date');
  const androidDatePart = useRef<Date | null>(null);

  const initial = (() => {
    if (value) {
      if (mode === 'time' && timeAsHHMM) {
        const m = /^(\d{2}):(\d{2})$/.exec(value);
        if (m) {
          const d = new Date();
          d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
          return d;
        }
      }
      const d = parseLocalDate(value);
      if (d) return d;
    }
    return new Date();
  })();

  const androidDatetime = Platform.OS !== 'ios' && mode === 'datetime';
  const pickerMode: DateFieldMode = androidDatetime ? androidStage : mode;

  const openPicker = useCallback(() => {
    if (androidDatetime) {
      androidDatePart.current = null;
      setAndroidStage('date');
    }
    setShow(true);
  }, [androidDatetime]);

  const closePicker = useCallback(() => setShow(false), []);

  const handleChange = useCallback(
    (_: unknown, selected?: Date) => {
      if (Platform.OS !== 'ios') setShow(false);
      if (!selected) return;

      if (androidDatetime) {
        if (androidStage === 'date') {
          androidDatePart.current = selected;
          setAndroidStage('time');
          // The time dialog cannot open until the date dialog has dismissed.
          setTimeout(() => setShow(true), 0);
          return;
        }
        const base = androidDatePart.current ?? selected;
        const combined = new Date(base);
        combined.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
        setAndroidStage('date');
        onChange(combined.toISOString());
        return;
      }

      if (mode === 'time' && timeAsHHMM) {
        onChange(localTimeString(selected));
        return;
      }

      onChange(mode === 'date' ? localDateString(selected) : selected.toISOString());
    },
    [androidDatetime, androidStage, mode, onChange, timeAsHHMM],
  );

  const display = formatDisplay(value, mode, timeAsHHMM);
  const iconName = mode === 'time' ? 'time-outline' : 'calendar-outline';
  const onTimeLeg = androidDatetime && androidStage === 'time';

  const picker = show ? (
    <DateTimePicker
      testID="date-field-picker"
      value={onTimeLeg ? (androidDatePart.current ?? initial) : initial}
      mode={pickerMode}
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      onChange={handleChange}
      // The bounds applied to the DATE leg must not also clamp the TIME
      // leg, or a minimumDate of "today" makes every hour before now
      // unpickable on the day the user chose.
      minimumDate={onTimeLeg ? undefined : minimumDate}
      maximumDate={onTimeLeg ? undefined : maximumDate}
    />
  ) : null;
  const shown = display || placeholder || (mode === 'time' ? 'Pick time' : 'Pick date');
  const a11yLabel = label ? `Pick ${label}` : 'Pick date';

  if (appearance === 'system') {
    let edge: string = ds.colors['border-strong'];
    if (show) edge = ds.colors.ring;
    if (error) edge = ds.tones.danger.ink;
    const edgeWidth = error || show ? 2 : 1;
    return (
      <View style={{ gap: 6 }}>
        {label ? <DsText variant="label">{label}</DsText> : null}
        <TouchableOpacity
          onPress={openPicker}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            minHeight: ds.sizes.controlHeight,
            borderRadius: radiusRoles.control,
            borderWidth: edgeWidth,
            borderColor: edge,
            backgroundColor: ds.colors.card,
            paddingHorizontal: ds.sizes.cardPadding - (edgeWidth - 1),
          }}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
          accessibilityValue={display ? { text: display } : undefined}
          accessibilityHint={error ?? hint ?? undefined}
          testID="date-field"
        >
          <Ionicons
            name={iconName}
            size={ds.sizes.iconSm}
            color={ds.colors['muted-foreground']}
            accessibilityElementsHidden
          />
          <DsText variant="body" tone={display ? 'default' : 'muted'} style={{ flex: 1 }}>
            {shown}
          </DsText>
        </TouchableOpacity>
        {error ? (
          <View accessibilityLiveRegion="polite">
            <DsText variant="caption" tone="destructive">
              {error}
            </DsText>
          </View>
        ) : null}
        {!error && hint ? (
          <DsText variant="caption" tone="muted">
            {hint}
          </DsText>
        ) : null}
        {picker}
        {show && Platform.OS === 'ios' ? (
          <View style={{ alignSelf: 'flex-end' }}>
            <Button
              size="sm"
              onPress={closePicker}
              accessibilityLabel="Done picking date"
              testID="date-field-done"
            >
              Done
            </Button>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View>
      {label ? (
        <Text
          className="font-semibold uppercase tracking-wide text-gray-500"
          style={{ marginBottom: t.sectionGap / 2, fontSize: t.fontXs }}
        >
          {label}
        </Text>
      ) : null}
      <TouchableOpacity
        onPress={openPicker}
        className={surfaceClassName}
        style={{
          // These are the same numbers `px-4` / `text-base` / `minHeight: 52`
          // used to carry, so moving them here changes nothing at the default
          // scale — and starts honouring senior mode the moment an app wraps
          // its tree in TokensProvider.
          minHeight: t.touchTarget + 4,
          paddingVertical: 14,
          paddingHorizontal: t.cardPadding,
        }}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        testID="date-field"
      >
        <Ionicons name={iconName} size={t.iconSm} color={iconColor ?? DEFAULT_ICON_COLOR} />
        <Text
          className={`flex-1 ${display ? 'text-gray-900' : 'text-gray-400'}`}
          style={{ marginLeft: t.sectionGap / 2, fontSize: t.fontBase }}
        >
          {shown}
        </Text>
      </TouchableOpacity>

      {picker}

      {/* The iOS spinner stays on screen, so it needs an explicit dismiss. */}
      {show && Platform.OS === 'ios' ? (
        <TouchableOpacity
          onPress={closePicker}
          className="bg-primary-500 self-end rounded-lg"
          style={{
            marginTop: t.sectionGap / 2,
            paddingHorizontal: t.cardPadding,
            paddingVertical: t.sectionGap / 2,
          }}
          accessibilityRole="button"
          accessibilityLabel="Done picking date"
          testID="date-field-done"
        >
          <Text className="font-semibold text-white" style={{ fontSize: t.fontBase }}>
            Done
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
