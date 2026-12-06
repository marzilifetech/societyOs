import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { palette } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  isGatePassUsable,
  passFacts,
  passNotice,
  passShareMessage,
  visitorChip,
  type PassVisitor,
} from '../../src/utils/visitor';

type Visitor = PassVisitor & { id: string };

/** The code, large, on a fixed light card: a QR must be dark on light to scan, in any theme. */
function GatePass({ visitor, onShare }: { visitor: Visitor; onShare: () => void }) {
  const ds = useDesignSystem();
  const token = visitor.qrToken ?? '';
  return (
    <Card padding="lg">
      <View style={[styles.pass, { gap: ds.sizes.sectionGap }]}>
        <Text variant="overline" tone="muted">
          Gate pass
        </Text>
        <View
          style={[styles.qr, { backgroundColor: palette.card }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Gate pass QR code for ${visitor.name ?? 'your visitor'}`}
        >
          <QRCode
            value={token}
            size={200}
            color={palette.foreground}
            backgroundColor={palette.card}
          />
        </View>
        <Text
          variant="title2"
          style={styles.code}
          accessibilityLabel={`Code ${token.split('').join(' ')}`}
        >
          {token}
        </Text>
        <Text variant="body" tone="muted" style={styles.center}>
          Show this to security at the gate, or share it with your visitor.
        </Text>
        <Button
          tone="secondary"
          onPress={onShare}
          accessibilityLabel={`Share the gate pass for ${visitor.name ?? 'your visitor'}`}
        >
          Share pass
        </Button>
      </View>
    </Card>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  const ds = useDesignSystem();
  return (
    <Card padding="lg">
      <View style={{ gap: ds.sizes.sectionGap }}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text variant="caption" tone="muted">
              {label}
            </Text>
            <Text variant="body">{value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** One visitor's pass: the code while it works, what happened once it doesn't. */
export default function VisitorPassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  const query = useQuery({
    queryKey: ['visitor', id],
    queryFn: () => api.get<Visitor>(`/visitors/${id}`),
  });
  const cancel = useMutation({
    mutationFn: () => api.patch(`/visitors/${id}/deny`, {}),
    onSuccess: () => {
      toast.show({ tone: 'success', message: 'Pass cancelled. The gate will not let them in.' });
      void qc.invalidateQueries({ queryKey: ['visitor', id] });
      void qc.invalidateQueries({ queryKey: ['my-visitors'] });
    },
    onError: (err: Error) =>
      toast.show({ tone: 'danger', message: err.message || 'Could not cancel the pass.' }),
  });

  const header = (
    <ScreenHeader
      variant="compact"
      title="Visitor pass"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/visitors'))}
    />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton width="60%" height={28} />
        <Skeleton height={320} />
      </Screen>
    );
  }
  if (query.isError && !query.data) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  const visitor = query.data;
  if (!visitor) {
    return (
      <Screen header={header}>
        <EmptyState
          icon="person-outline"
          title="Pass not found"
          body="It may have been removed. Your other visitors are on the Visitors tab."
        />
      </Screen>
    );
  }

  const chip = visitorChip(visitor);
  const notice = passNotice(visitor);
  const usable = isGatePassUsable(visitor);
  const share = () => void Share.share({ message: passShareMessage(visitor) });

  return (
    <Screen header={header} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <View style={styles.title}>
        <Text variant="title1">{visitor.name?.trim() || 'Visitor'}</Text>
        <View style={styles.row}>
          <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
        </View>
      </View>

      {notice ? <Banner tone="neutral" title={notice.title} body={notice.body} /> : null}

      {usable && visitor.qrToken ? <GatePass visitor={visitor} onShare={share} /> : null}

      <Facts rows={passFacts(visitor)} />

      {usable ? (
        <Button
          tone="outline"
          loading={cancel.isPending}
          onPress={() => setConfirming(true)}
          accessibilityLabel={`Cancel the pass for ${visitor.name ?? 'this visitor'}`}
        >
          Cancel this pass
        </Button>
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title="Cancel this pass?"
        body={`The gate will not let ${visitor.name?.trim() || 'them'} in with it. You can invite them again later.`}
        confirmLabel="Cancel pass"
        cancelLabel="Keep pass"
        destructive
        onConfirm={() => {
          setConfirming(false);
          cancel.mutate();
        }}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { gap: 8 },
  row: { flexDirection: 'row' },
  pass: { alignItems: 'center' },
  qr: { padding: 12, borderRadius: 12 },
  code: { letterSpacing: 4, fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center' },
  fact: { gap: 2 },
});
