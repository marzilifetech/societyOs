// Salary slips: display only. Reads GET /staff/salary; nothing here moves money.

import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Modal, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

import { palettes, radiusRoles } from '@marzi/tokens/native';
import { formatINR } from '@marzi/ui-core';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  SegmentedControl,
  Skeleton,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

interface SalarySlip {
  id: string;
  period: string; // YYYY-MM
  // Older API builds sent these Decimal amounts as strings.
  grossPay: number | string;
  deductions: number | string;
  netPay: number | string;
  fileUrl?: string;
  generatedAt?: string;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-03" → "March 2026"; anything malformed is shown as it came. */
function periodLabel(period: string) {
  const [y, m] = period.split('-');
  const month = MONTHS[parseInt(m, 10) - 1];
  return month && y ? `${month} ${y}` : period;
}

const amount = (v: number | string) => Number(v) || 0;
const inr = (v: number | string) => formatINR(amount(v));

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR].map((y) => ({
  value: String(y),
  label: String(y),
}));

/** The viewer is dark whatever the theme: a document reads best on black. */
const VIEWER = palettes.dark;

export default function SalaryScreen() {
  const ds = useDesignSystem();
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [open, setOpen] = useState<SalarySlip | null>(null);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['staff-salary', year],
    queryFn: () => getUnwrappedArray<SalarySlip>(`/staff/salary?year=${year}`),
  });
  const slips = data ?? [];
  const total = slips.reduce((sum, s) => sum + amount(s.netPay), 0);

  let body;
  if (isLoading) {
    body = (
      <View style={styles.gap}>
        <Skeleton height={132} radius={radiusRoles.card} />
        <Skeleton height={132} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message="Your salary slips couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else if (slips.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="cash-outline"
          title={`No salary slips for ${year}`}
          body="Slips appear here once the office publishes them."
        />
      </Card>
    );
  } else {
    body = (
      <>
        {slips.map((slip) => (
          <SlipCard key={slip.id} slip={slip} onOpen={slip.fileUrl ? () => setOpen(slip) : null} />
        ))}
        <Card variant="tinted" tint="info">
          <View
            accessible
            accessibilityLabel={`Total take-home in ${year}: ${formatINR(total)}`}
            style={styles.between}
          >
            <Text variant="body">Total take-home in {year}</Text>
            <Text variant="headline">{formatINR(total)}</Text>
          </View>
        </Card>
      </>
    );
  }

  return (
    <SafeAreaView
      testID="staff-salary"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Salary slips" />
      <ScrollView
        contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <SegmentedControl<string>
          accessibilityLabel="Year"
          options={YEARS}
          value={year}
          onChange={setYear}
        />
        {body}
      </ScrollView>
      <PayslipViewer slip={open} onClose={() => setOpen(null)} />
    </SafeAreaView>
  );
}

function SlipCard({ slip, onOpen }: { slip: SalarySlip; onOpen: (() => void) | null }) {
  const ds = useDesignSystem();
  const period = periodLabel(slip.period);
  const label =
    `${period}. Take-home ${inr(slip.netPay)}. ` +
    `Gross ${inr(slip.grossPay)}, deductions ${inr(slip.deductions)}.`;
  return (
    <Card testID={`slip-${slip.id}`}>
      <View accessible accessibilityLabel={label} style={styles.gap}>
        <View style={styles.between}>
          <Text variant="headline">{period}</Text>
          <View style={styles.end}>
            <Text variant="title3" style={{ color: ds.colors['primary-ink'] }}>
              {inr(slip.netPay)}
            </Text>
            <Text variant="caption" tone="muted">
              Take-home
            </Text>
          </View>
        </View>
        <Divider />
        <View style={styles.cells}>
          <Cell label="Gross" value={inr(slip.grossPay)} />
          <Cell label="Deductions" value={inr(slip.deductions)} />
        </View>
      </View>
      {onOpen ? (
        <View style={styles.action}>
          <Button
            tone="outline"
            icon="document-text-outline"
            fullWidth
            accessibilityLabel={`View the ${period} payslip`}
            onPress={onOpen}
          >
            View payslip
          </Button>
        </View>
      ) : null}
    </Card>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.flex1}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

function PayslipViewer({ slip, onClose }: { slip: SalarySlip | null; onClose: () => void }) {
  return (
    <Modal visible={!!slip} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        testID="payslip-viewer"
        style={[styles.fill, { backgroundColor: VIEWER.scrim }]}
      >
        <View style={styles.viewerBar}>
          <Text
            variant="headline"
            numberOfLines={1}
            style={[styles.flex1, { color: VIEWER.foreground }]}
          >
            {slip ? `${periodLabel(slip.period)} payslip` : 'Payslip'}
          </Text>
          <IconButton
            icon="close"
            tone="inverse"
            accessibilityLabel="Close payslip"
            onPress={onClose}
          />
        </View>
        {slip?.fileUrl ? (
          <WebView
            source={{ uri: slip.fileUrl }}
            style={styles.fill}
            originWhitelist={['https://*']}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  content: { gap: 12, flexGrow: 1 },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  end: { alignItems: 'flex-end' },
  cells: { flexDirection: 'row', gap: 16 },
  action: { marginTop: 12 },
  viewerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
