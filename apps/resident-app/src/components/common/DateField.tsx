import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';

import { localDateString, parseLocalDate } from '../../utils/date';

type Mode = 'date' | 'time' | 'datetime';

interface Props {
  label?: string;
  value: string | null; // YYYY-MM-DD (mode='date'), ISO string, or HH:MM (timeAsHHMM)
  onChange: (iso: string) => void;
  mode?: Mode;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  /** When true, store result as 'HH:MM' (24h) — useful for medication reminders. */
  timeAsHHMM?: boolean;
}

function formatDisplay(value: string | null, mode: Mode, timeAsHHMM?: boolean): string {
  if (!value) return '';
  if (mode === 'time') {
    if (timeAsHHMM) return value;
    const d = new Date(value);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  if (mode === 'date') {
    const d = parseLocalDate(value);
    if (!d) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const d = new Date(value);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Cross-platform date/time picker button. Replaces free-text date inputs.
 * On confirm: mode='date' gives the picked local calendar date as YYYY-MM-DD
 * (an ISO timestamp of local midnight is the previous day in UTC for IST);
 * 'datetime'/'time' give an ISO string (or HH:MM if timeAsHHMM).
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
}: Props) {
  const [show, setShow] = useState(false);
  // Android has no native 'datetime' picker — chain date then time. Tracks which
  // leg of the chain is showing and the date chosen in the first leg.
  const [androidStage, setAndroidStage] = useState<'date' | 'time'>('date');
  const androidDatePart = useRef<Date | null>(null);

  const initial = (() => {
    if (value) {
      if (mode === 'time' && timeAsHHMM) {
        const m = value.match(/^(\d{2}):(\d{2})$/);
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

  // Android can't render mode='datetime' — split it into a date leg then a time leg.
  const androidDatetime = Platform.OS !== 'ios' && mode === 'datetime';
  const pickerMode: Mode = androidDatetime ? androidStage : mode;

  const openPicker = () => {
    if (androidDatetime) {
      androidDatePart.current = null;
      setAndroidStage('date');
    }
    setShow(true);
  };

  const handleChange = (_: unknown, selected?: Date) => {
    if (Platform.OS !== 'ios') setShow(false);
    if (!selected) return;
    if (androidDatetime) {
      if (androidStage === 'date') {
        androidDatePart.current = selected;
        setAndroidStage('time');
        // Re-open for the time leg after the date dialog closes.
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
      const hh = String(selected.getHours()).padStart(2, '0');
      const mm = String(selected.getMinutes()).padStart(2, '0');
      onChange(`${hh}:${mm}`);
      return;
    }
    onChange(mode === 'date' ? localDateString(selected) : selected.toISOString());
  };

  const display = formatDisplay(value, mode, timeAsHHMM);
  const iconName = mode === 'time' ? 'time-outline' : 'calendar-outline';

  return (
    <View>
      {label && (
        <Text className="text-gray-500 text-xs font-semibold mb-2 uppercase tracking-wide">
          {label}
        </Text>
      )}
      <TouchableOpacity
        onPress={openPicker}
        className="bg-gray-100 border border-gray-200 rounded-xl px-4 flex-row items-center"
        style={{ minHeight: 52, paddingVertical: 14 }}
        accessibilityRole="button"
        accessibilityLabel={label ? `Pick ${label}` : 'Pick date'}
      >
        <Ionicons name={iconName} size={18} color="#6B7280" />
        <Text className={`ml-2 flex-1 text-base ${display ? 'text-gray-900' : 'text-gray-400'}`}>
          {display || placeholder || (mode === 'time' ? 'Pick time' : 'Pick date')}
        </Text>
      </TouchableOpacity>

      {show && (
        <DateTimePicker
          value={
            androidDatetime && androidStage === 'time'
              ? (androidDatePart.current ?? initial)
              : initial
          }
          mode={pickerMode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleChange}
          minimumDate={androidDatetime && androidStage === 'time' ? undefined : minimumDate}
          maximumDate={androidDatetime && androidStage === 'time' ? undefined : maximumDate}
        />
      )}

      {/* iOS spinner stays visible — provide a Done button. */}
      {show && Platform.OS === 'ios' && (
        <TouchableOpacity
          onPress={() => setShow(false)}
          className="self-end mt-2 px-4 py-2 bg-primary-500 rounded-lg"
          accessibilityRole="button"
          accessibilityLabel="Done picking date"
        >
          <Text className="text-white font-semibold">Done</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
