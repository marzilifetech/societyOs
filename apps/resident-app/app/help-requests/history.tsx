import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import {
  ScreenHeader,
  Display,
  RoundCard,
  PillButton,
  SegmentedTabs,
  StatusPill,
  IconCircle,
  rd,
} from '../../src/components/ui';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';
import { conciergeStatus, conciergeTypeLabel, isConciergeActive } from '../../src/utils/concierge';

// Request History screen — Figma SegmentedTabs (All / Active / Past)
// Fetches GET /concierge/my and filters client-side — no separate history endpoint needed.

type HelpRequest = {
  id: string;
  category?: string;
  type?: string;
  description: string;
  urgency?: string;
  status: string;
  createdAt: string;
  preferredTime?: string;
  staffName?: string;
};

type Tab = 'all' | 'active' | 'past';

function fmtDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function HelpRequestHistoryScreen() {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>('all');

  const { data, isPlaceholderData, isError, refetch } = useQuery<HelpRequest[]>({
    queryKey: ['concierge-requests'],
    queryFn: () => api.get<HelpRequest[]>('/concierge/my'),
    placeholderData: [],
  });
  const isLoading = isPlaceholderData && !isError;

  const items = Array.isArray(data) ? data : [];

  const filtered = items.filter((item) => {
    if (tab === 'all') return true;
    if (tab === 'active') return isConciergeActive(item.status);
    return !isConciergeActive(item.status);
  });

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScreenHeader title="Request History" />

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: t.textMuted, fontSize: t.fontBase }}>Loading…</Text>
        </View>
      ) : isError && items.length === 0 ? (
        <ErrorCard
          message="Your requests couldn't be loaded. Please try again — your requests are safe."
          onRetry={() => refetch()}
        />
      ) : items.length === 0 ? (
        /* Empty state */
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }}
        >
          <IconCircle size={72} bg={rd.inkSoft}>
            <Ionicons name="reader-outline" size={36} color={t.textMuted} />
          </IconCircle>
          <Display size="sm" align="center" style={{ marginTop: 18, marginBottom: 10 }}>
            No requests yet
          </Display>
          <Text
            style={{
              textAlign: 'center',
              color: t.textMuted,
              fontSize: t.fontBase,
              lineHeight: t.fontBase * 1.6,
            }}
          >
            Your staff help requests will appear here once submitted.
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: t.screenPadding,
            paddingTop: 16,
            paddingBottom: 24,
          }}
        >
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={[
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'past', label: 'Past' },
            ]}
            style={{ marginBottom: 18 }}
          />

          {filtered.length === 0 ? (
            <View style={{ alignItems: 'center', paddingTop: 40 }}>
              <Text style={{ color: t.textMuted, fontSize: t.fontBase }}>
                No {tab === 'active' ? 'active' : 'past'} requests
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {filtered.map((item) => {
                const status = conciergeStatus(item.status);
                const active = isConciergeActive(item.status);
                return (
                  <RoundCard
                    key={item.id}
                    tone="white"
                    padding={t.cardPaddingLg}
                    onPress={() => router.push(`/help-requests/${item.id}` as any)}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        marginBottom: 6,
                      }}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontSize: t.fontBase, fontWeight: '700', color: t.textPrimary }}
                        >
                          {item.category ?? conciergeTypeLabel(item.type)}
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            marginTop: 4,
                            gap: 4,
                          }}
                        >
                          <Ionicons name="calendar-outline" size={13} color={t.textMuted} />
                          <Text style={{ fontSize: t.fontSm, color: t.textMuted }}>
                            {fmtDate(item.createdAt)}
                          </Text>
                        </View>
                      </View>
                      <StatusPill label={status.label} tone={status.tone} />
                    </View>

                    {item.description ? (
                      <Text
                        numberOfLines={2}
                        style={{ fontSize: t.fontSm, color: t.textSecondary, marginTop: 4 }}
                      >
                        {item.description}
                      </Text>
                    ) : null}

                    {active && (
                      <TouchableOpacity
                        onPress={() => router.push(`/help-requests/${item.id}` as any)}
                        style={{ marginTop: 12, alignSelf: 'flex-start' }}
                      >
                        <Text
                          style={{ fontSize: t.fontSm, fontWeight: '700', color: t.textPrimary }}
                        >
                          Track →
                        </Text>
                      </TouchableOpacity>
                    )}
                  </RoundCard>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      <SafeAreaView
        edges={['bottom']}
        style={{
          backgroundColor: palette.background,
          borderTopWidth: 1,
          borderTopColor: rd.cardBorder,
        }}
      >
        <View
          style={{ paddingHorizontal: t.screenPadding, paddingTop: 12, paddingBottom: 6, gap: 10 }}
        >
          <PillButton
            label="Request Help"
            tone="dark"
            onPress={() => router.push('/help-requests/new' as any)}
          />
          <PillButton label="Back" tone="light" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    </View>
  );
}
