import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { View, ScrollView, ActivityIndicator } from 'react-native';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { ScreenHeader, Display, IconCircle, rd } from '../../src/components/ui';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';
import { birthdayLabel, daysUntilBirthday, upcomingBirthdays } from '../../src/lib/birthdays';

type Birthday = {
  id: string;
  name: string;
  flat: string;
  date: string; // ISO date string
};

type Group = 'Today' | 'This Week' | 'Next Week';

// -------------------------------------------------------------------------
// Grouping helpers
// -------------------------------------------------------------------------
function groupBirthdays(list: Birthday[]): Record<Group, Birthday[]> {
  const today = new Date();
  const groups: Record<Group, Birthday[]> = { Today: [], 'This Week': [], 'Next Week': [] };
  for (const b of upcomingBirthdays(list, today)) {
    // Counted by calendar date — the old day-of-year arithmetic was off by
    // one across the end of a leap year.
    const days = daysUntilBirthday(b.date, today);
    if (days === 0) groups.Today.push(b);
    else if (days <= 7) groups['This Week'].push(b);
    else groups['Next Week'].push(b);
  }
  return groups;
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

// -------------------------------------------------------------------------
// Screen
// -------------------------------------------------------------------------
export default function BirthdaysScreen() {
  const t = useTheme();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['birthdays'],
    queryFn: () => api.get<Birthday[]>('/residents/birthdays'),
  });

  const list: Birthday[] = Array.isArray(data) ? data : [];
  const groups = groupBirthdays(list);
  // Anyone in the next two weeks — not merely anyone with a birthday on file.
  // With birthdays only further out, the page rendered blank.
  const hasAny = groups.Today.length + groups['This Week'].length + groups['Next Week'].length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScreenHeader title="Birthdays" />

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={t.accentPrimary} />
        </View>
      ) : isError && !data ? (
        <ErrorCard
          message="Birthdays couldn't be loaded. Please try again."
          onRetry={() => refetch()}
        />
      ) : !hasAny ? (
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}
        >
          <Display size="md" align="center">
            No birthdays in the next two weeks
          </Display>
          <Text
            style={{
              textAlign: 'center',
              color: t.textMuted,
              fontSize: t.fontBase,
              marginTop: 8,
              lineHeight: t.fontBase * 1.5,
            }}
          >
            When a neighbour's birthday is coming up, it will appear here.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: t.screenPadding,
            paddingTop: 8,
            paddingBottom: 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          {(['Today', 'This Week', 'Next Week'] as Group[]).map((group) => {
            const items = groups[group];
            if (items.length === 0) return null;
            return (
              <View key={group} style={{ marginBottom: 28 }}>
                {/* Group header */}
                <Text
                  style={{
                    fontSize: t.fontBase,
                    fontWeight: '700',
                    color: t.textMuted,
                    marginBottom: 8,
                    marginTop: 8,
                  }}
                >
                  {group}
                </Text>

                {/* Rows */}
                {items.map((b, i) => (
                  <BirthdayRow key={b.id} birthday={b} isLast={i === items.length - 1} t={t} />
                ))}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

// -------------------------------------------------------------------------
// Birthday row
// -------------------------------------------------------------------------
function BirthdayRow({
  birthday,
  isLast,
  t,
}: {
  birthday: Birthday;
  isLast: boolean;
  t: ReturnType<typeof useTheme>;
}) {
  const initStr = initials(birthday.name);
  const dateLabel = birthdayLabel(birthday.date);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: rd.cardBorder,
      }}
    >
      <IconCircle size={48} bg={rd.crimsonSoft}>
        <Text style={{ fontSize: t.fontSm, fontWeight: '700', color: t.accentPrimary }}>
          {initStr}
        </Text>
      </IconCircle>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: t.fontBase, fontWeight: '700', color: t.textPrimary }}>
          {birthday.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
          <Ionicons name="calendar-outline" size={12} color={t.textMuted} />
          <Text style={{ fontSize: t.fontSm, color: t.textMuted }}>
            {dateLabel}
            {'  '}•{'  '}Flat {birthday.flat}
          </Text>
        </View>
      </View>
    </View>
  );
}
