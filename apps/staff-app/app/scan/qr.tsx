import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palettes, radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ConfirmDialog,
  Divider,
  EmptyState,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { QrScanner, nativeScannerAvailable } from '../../src/components/QrScanner';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { couldBeGateCode, isGateCode, normaliseGateCode } from '../../src/lib/gate-code';
import { checkPermission, ensurePermission } from '../../src/lib/permissions';
import { approvalLabel, visitStatusLabel } from '../../src/lib/status-theme';

type Visitor = {
  id: string;
  name: string;
  purpose?: string;
  approvalStatus?: string;
  status?: string;
  validUntil?: string;
  resident?: { flat?: { number?: string; block?: string } };
};

/** What the guard is currently looking at. */
type Phase =
  | { kind: 'scanning' }
  | { kind: 'verifying' }
  | { kind: 'visitor'; visitor: Visitor }
  | { kind: 'error'; message: string }
  | { kind: 'done'; allowed: boolean; name: string };

/**
 * The live preview is always dark, whatever the phone's theme, so the chrome
 * over it takes the dark palette's roles.
 */
const CAMERA = palettes.dark;
const SCAN_FRAME = 250;
const CORNER = 44;

function flatLabel(visitor: Visitor): string {
  const flat = visitor.resident?.flat;
  if (!flat) return '—';
  return [flat.block, flat.number].filter(Boolean).join('-') || '—';
}

const reason = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const buzz = (type: Haptics.NotificationFeedbackType) =>
  void swallow(() => Haptics.notificationAsync(type));

export default function QrScanScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'scanning' });
  const [torch, setTorch] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [confirmReject, setConfirmReject] = useState(false);
  // The code under the pass, for when the QR will not scan. Home's "Enter
  // code" tile opens this screen with the field already up.
  const { entry } = useLocalSearchParams<{ entry?: string }>();
  const [typing, setTyping] = useState(entry === 'code');
  const [typed, setTyped] = useState('');
  const [byCode, setByCode] = useState(false);

  // Check on mount without prompting — the "Allow camera" button below owns
  // the ask, so the OS dialog appears on a deliberate tap rather than the
  // instant the screen opens.
  useEffect(() => {
    void checkPermission('camera').then((r) => setHasPermission(r.granted));
  }, []);

  /**
   * Ask for the camera, and take the user to settings if the refusal is
   * permanent. Re-requesting a blocked permission shows no dialog at all on
   * Android 13+, so the old "Allow camera" button became inert after the first
   * refusal — it looked broken rather than blocked.
   */
  const requestCamera = async () => {
    const r = await ensurePermission('camera', {
      blockedMessage: 'Scanning a gate pass needs the camera.',
    });
    setHasPermission(r.granted);
  };

  const invalidateVisitors = () => {
    void qc.invalidateQueries({ queryKey: ['staff-visitors-pending'] });
    void qc.invalidateQueries({ queryKey: ['staff-visitors-pending-count'] });
  };

  const reset = () => {
    setPhase({ kind: 'scanning' });
    setToken(null);
  };

  const lookup = useMutation({
    mutationFn: ({ qr }: { qr: string; byCode: boolean }) => api.get<Visitor>(`/visitors/qr/${qr}`),
    onSuccess: (data) => {
      setTyping(false);
      setPhase({ kind: 'visitor', visitor: data });
      buzz(Haptics.NotificationFeedbackType.Success);
    },
    onError: (err: unknown, vars) => {
      setTyping(false);
      // A mistyped code is the likeliest 404, and "Visitor not found" does
      // not tell the guard what to do about it.
      const noSuchCode = vars.byCode && (err as { status?: number } | null)?.status === 404;
      setPhase({
        kind: 'error',
        message: noSuchCode
          ? `No pass has the code ${vars.qr}. Check it with the visitor.`
          : reason(err, 'This pass could not be read.'),
      });
      buzz(Haptics.NotificationFeedbackType.Error);
    },
  });

  const approve = useMutation({
    mutationFn: (id: string) => api.patch(`/staff/visitors/${id}/approve`, {}),
    onSuccess: (data) => {
      setPhase({ kind: 'visitor', visitor: data as Visitor });
      invalidateVisitors();
      buzz(Haptics.NotificationFeedbackType.Success);
    },
    onError: (err: unknown) =>
      setPhase({ kind: 'error', message: reason(err, 'Could not approve. Try again.') }),
  });

  const reject = useMutation({
    mutationFn: (id: string) => api.patch(`/staff/visitors/${id}/reject`, {}),
    onSuccess: () => {
      invalidateVisitors();
      const name = phase.kind === 'visitor' ? phase.visitor.name : 'Visitor';
      setPhase({ kind: 'done', allowed: false, name });
    },
    onError: (err: unknown) =>
      setPhase({ kind: 'error', message: reason(err, 'Could not reject. Try again.') }),
  });

  const decision = useMutation({
    mutationFn: ({ allow }: { allow: boolean }) =>
      api.post('/visitors/check-in', { qrToken: token, decision: allow ? 'ALLOW' : 'DENY' }),
    onSuccess: (_data, vars) => {
      const name = phase.kind === 'visitor' ? phase.visitor.name : 'Visitor';
      setPhase({ kind: 'done', allowed: vars.allow, name });
      invalidateVisitors();
      buzz(
        vars.allow
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      );
    },
    onError: (err: unknown) =>
      setPhase({ kind: 'error', message: reason(err, 'Could not record entry. Try again.') }),
  });

  const handleScan = (data: string) => {
    // The scanner de-dupes, but a second DIFFERENT code arriving while a
    // lookup is in flight would still race — hold the phase as the guard.
    if (phase.kind !== 'scanning') return;
    setToken(data);
    setByCode(false);
    setPhase({ kind: 'verifying' });
    void swallow(() => Haptics.selectionAsync());
    lookup.mutate({ qr: data, byCode: false });
  };

  const findByCode = () => {
    if (!isGateCode(typed) || phase.kind !== 'scanning') return;
    setToken(typed);
    setByCode(true);
    setPhase({ kind: 'verifying' });
    lookup.mutate({ qr: typed, byCode: true });
  };

  const typeAgain = () => {
    setPhase({ kind: 'scanning' });
    setToken(null);
    setTyping(true);
  };

  const codeSheet = (
    <BottomSheet
      visible={typing && (phase.kind === 'scanning' || phase.kind === 'verifying')}
      title="Type the pass code"
      onClose={() => setTyping(false)}
    >
      <View style={styles.gap}>
        <Text variant="body" tone="muted">
          The eight letters and numbers under the visitor’s QR code.
        </Text>
        <TextField
          label="Pass code"
          value={typed}
          onChangeText={(text) => setTyped(normaliseGateCode(text))}
          placeholder="AB12CD34"
          error={couldBeGateCode(typed) ? undefined : 'A pass code has only 0–9 and A–F.'}
        />
        <Button
          size="lg"
          fullWidth
          icon="search"
          disabled={!isGateCode(typed)}
          loading={phase.kind === 'verifying'}
          onPress={findByCode}
        >
          Find pass
        </Button>
      </View>
    </BottomSheet>
  );

  /* ── result states (camera released) ──────────────────────────────────── */

  if (phase.kind === 'done') {
    return <ResultScreen allowed={phase.allowed} name={phase.name} onNext={reset} />;
  }

  if (phase.kind === 'visitor' || phase.kind === 'error') {
    let subtitle = 'Ask the visitor to check with the resident';
    if (phase.kind === 'visitor') {
      subtitle =
        phase.visitor.approvalStatus === 'PENDING'
          ? 'Approve before allowing entry'
          : 'Verify before allowing entry';
    }
    return (
      <SafeAreaView
        testID="staff-qr-scan"
        edges={['top']}
        style={[styles.fill, { backgroundColor: ds.colors.background }]}
      >
        <AppHeader
          title={phase.kind === 'error' ? 'Pass not valid' : 'Visitor details'}
          subtitle={subtitle}
          onBack={reset}
        />
        <ScrollView
          contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        >
          {phase.kind === 'error' ? (
            <>
              <Card padding="lg">
                <View style={[styles.centred, styles.gap]}>
                  <View
                    style={[
                      styles.iconCircle,
                      styles.centred,
                      { backgroundColor: ds.tones.danger.surface },
                    ]}
                  >
                    <Ionicons name="close-circle" size={28} color={ds.tones.danger.ink} />
                  </View>
                  <Text variant="headline" style={styles.centredText}>
                    {phase.message}
                  </Text>
                </View>
              </Card>
              {byCode ? (
                <Button size="lg" fullWidth icon="keypad-outline" onPress={typeAgain}>
                  Type the code again
                </Button>
              ) : null}
              <Button
                size="lg"
                fullWidth
                tone={byCode ? 'outline' : 'primary'}
                icon="scan"
                onPress={reset}
              >
                Scan again
              </Button>
            </>
          ) : (
            <VisitorDecision
              visitor={phase.visitor}
              busy={approve.isPending || reject.isPending || decision.isPending}
              approving={approve.isPending}
              rejecting={reject.isPending}
              deciding={decision.isPending}
              onApprove={() => approve.mutate(phase.visitor.id)}
              onReject={() => setConfirmReject(true)}
              onAllow={() => decision.mutate({ allow: true })}
              onDeny={() => decision.mutate({ allow: false })}
              onRescan={reset}
            />
          )}
        </ScrollView>
        <ConfirmDialog
          visible={confirmReject && phase.kind === 'visitor'}
          title="Reject this visitor?"
          body={
            phase.kind === 'visitor'
              ? `${phase.visitor.name} will not be allowed in, and the resident is told.`
              : undefined
          }
          confirmLabel="Reject"
          destructive
          testID="reject-dialog"
          onConfirm={() => {
            setConfirmReject(false);
            if (phase.kind === 'visitor') reject.mutate(phase.visitor.id);
          }}
          onCancel={() => setConfirmReject(false)}
        />
      </SafeAreaView>
    );
  }

  /* ── permission states ────────────────────────────────────────────────── */

  if (hasPermission === null) {
    return (
      <View style={[styles.fill, styles.centred, { backgroundColor: CAMERA.scrim }]}>
        <ActivityIndicator color={CAMERA.foreground} />
        {codeSheet}
      </View>
    );
  }

  if (!hasPermission) {
    return (
      <SafeAreaView
        testID="staff-qr-scan"
        edges={['top']}
        style={[styles.fill, { backgroundColor: ds.colors.background }]}
      >
        <AppHeader title="Scan gate pass" />
        <View style={[styles.fill, styles.centred, { padding: ds.sizes.screenPadding }]}>
          <EmptyState
            icon="camera-outline"
            title="Camera access needed"
            body="The camera is only used to read visitor QR passes at the gate."
            action={{ label: 'Allow camera', onPress: () => void requestCamera() }}
          />
          <Button tone="outline" icon="keypad-outline" onPress={() => setTyping(true)}>
            Type the code instead
          </Button>
        </View>
        {codeSheet}
      </SafeAreaView>
    );
  }

  /* ── live camera ──────────────────────────────────────────────────────── */

  const verifying = phase.kind === 'verifying';
  const glass = `${CAMERA.scrim}66`;

  return (
    <View style={[styles.fill, { backgroundColor: CAMERA.scrim }]}>
      <QrScanner
        style={styles.fill}
        torch={torch}
        // Stop emitting while a lookup is in flight rather than unmounting the
        // camera — remounting costs ~400ms of black preview on re-entry.
        paused={verifying || typing}
        onScan={handleScan}
      />

      {/* Overlay chrome. pointerEvents box-none so taps fall through to
          nothing except the actual buttons. StyleSheet.absoluteFill, not
          `inset-0`: NativeWind does not translate `inset-0` on this version,
          so the overlay collapsed to its content height. */}
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.cameraBar} pointerEvents="box-none">
          <Tappable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={[styles.round, { backgroundColor: glass }]}
          >
            <Ionicons name="chevron-back" size={22} color={CAMERA.foreground} />
          </Tappable>
          <Text
            variant="headline"
            accessibilityRole="header"
            style={[styles.flex1, styles.centredText, { color: CAMERA.foreground }]}
          >
            Scan gate pass
          </Text>
          <Tappable
            onPress={() => setTorch((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={torch ? 'Turn off flashlight' : 'Turn on flashlight'}
            accessibilityState={{ selected: torch }}
            style={[styles.round, { backgroundColor: torch ? CAMERA.foreground : glass }]}
          >
            <Ionicons
              name={torch ? 'flashlight' : 'flashlight-outline'}
              size={20}
              color={torch ? CAMERA.background : CAMERA.foreground}
            />
          </Tappable>
        </View>

        <View style={[styles.fill, styles.centred]} pointerEvents="none">
          <ScanFrame active={!verifying} />
          {verifying ? (
            <View style={[styles.checking, { backgroundColor: `${CAMERA.scrim}B3` }]}>
              <ActivityIndicator color={CAMERA.foreground} />
              <Text variant="body" style={{ color: CAMERA.foreground }}>
                Checking pass…
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.cameraFoot} pointerEvents="none">
          <Text variant="body" style={[styles.centredText, { color: CAMERA.foreground }]}>
            Point the camera at the visitor’s QR code
          </Text>
          {nativeScannerAvailable ? (
            <Text
              variant="caption"
              style={[styles.centredText, { color: CAMERA['muted-foreground'] }]}
            >
              Fast scan enabled
            </Text>
          ) : null}
        </View>
        <View style={styles.typeCode} pointerEvents="box-none">
          <Button
            tone="inverse"
            icon="keypad-outline"
            disabled={verifying}
            onPress={() => setTyping(true)}
          >
            Type the code
          </Button>
        </View>
      </SafeAreaView>
      {codeSheet}
    </View>
  );
}

/* ────────────────────────────── pieces ────────────────────────────────── */

const CORNERS = [
  { key: 'tl', top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 },
  { key: 'tr', top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 },
  {
    key: 'bl',
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 16,
  },
  {
    key: 'br',
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16,
  },
] as const;

/** Four corner brackets — the standard "aim here" affordance. */
function ScanFrame({ active }: { active: boolean }) {
  const color = active ? CAMERA.foreground : CAMERA['muted-foreground'];
  return (
    <View style={styles.frame}>
      {CORNERS.map(({ key, ...corner }) => (
        <View key={key} style={[styles.corner, corner, { borderColor: color }]} />
      ))}
    </View>
  );
}

function VisitorDecision({
  visitor,
  busy,
  approving,
  rejecting,
  deciding,
  onApprove,
  onReject,
  onAllow,
  onDeny,
  onRescan,
}: {
  visitor: Visitor;
  busy: boolean;
  approving: boolean;
  rejecting: boolean;
  deciding: boolean;
  onApprove: () => void;
  onReject: () => void;
  onAllow: () => void;
  onDeny: () => void;
  onRescan: () => void;
}) {
  const pendingApproval = visitor.approvalStatus === 'PENDING';
  const rejected = visitor.approvalStatus === 'REJECTED';

  return (
    <>
      <Card padding="lg">
        <Text variant="overline" tone="muted">
          Visitor
        </Text>
        <Text variant="title1" style={styles.name}>
          {visitor.name}
        </Text>
        <DetailRow label="Flat" value={flatLabel(visitor)} />
        {visitor.purpose ? <DetailRow label="Purpose" value={visitor.purpose} /> : null}
        {visitor.validUntil ? (
          <DetailRow label="Expires" value={new Date(visitor.validUntil).toLocaleString('en-IN')} />
        ) : null}
        {visitor.status ? (
          <DetailRow label="Visit status" value={visitStatusLabel(visitor.status)} />
        ) : null}
        {visitor.approvalStatus ? (
          <DetailRow label="Approval" value={approvalLabel(visitor.approvalStatus)} />
        ) : null}
      </Card>

      {rejected ? (
        <Banner tone="danger" title="This visitor was rejected and cannot enter." />
      ) : (
        // Equal targets, the decision named in each.
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Button
              tone="outline"
              size="lg"
              fullWidth
              icon="close"
              loading={pendingApproval ? rejecting : deciding}
              disabled={busy}
              onPress={pendingApproval ? onReject : onDeny}
            >
              {pendingApproval ? 'Reject' : 'Deny entry'}
            </Button>
          </View>
          <View style={styles.flex1}>
            <Button
              size="lg"
              fullWidth
              icon="checkmark"
              loading={pendingApproval ? approving : deciding}
              disabled={busy}
              onPress={pendingApproval ? onApprove : onAllow}
            >
              {pendingApproval ? 'Approve' : 'Allow entry'}
            </Button>
          </View>
        </View>
      )}

      <Button tone="ghost" icon="scan" onPress={onRescan}>
        Scan another pass
      </Button>
    </>
  );
}

/**
 * Full-screen outcome. Replaces the old `Alert.alert(...)` confirmations: at a
 * gate, in daylight, a colour-filled screen readable at arm's length is far
 * better feedback than a small modal, and it keeps the "scan next" action
 * under the guard's thumb. The outcome is in words and an icon, never colour
 * alone.
 */
function ResultScreen({
  allowed,
  name,
  onNext,
}: {
  allowed: boolean;
  name: string;
  onNext: () => void;
}) {
  const ds = useDesignSystem();
  const fill = allowed ? ds.colors.success : ds.colors.destructive;
  const ink = allowed ? ds.colors['success-foreground'] : ds.colors['destructive-foreground'];
  return (
    <SafeAreaView testID="staff-qr-result" style={[styles.fill, { backgroundColor: fill }]}>
      <View
        style={[styles.fill, styles.centred, styles.gap, { padding: ds.sizes.screenPadding }]}
        accessibilityLiveRegion="assertive"
      >
        <View style={[styles.resultIcon, styles.centred, { borderColor: ink }]}>
          <Ionicons name={allowed ? 'checkmark' : 'close'} size={52} color={ink} />
        </View>
        <Text variant="display" style={[styles.centredText, { color: ink }]}>
          {allowed ? 'Entry allowed' : 'Entry denied'}
        </Text>
        <Text variant="title3" style={[styles.centredText, { color: ink }]}>
          {name}
        </Text>
      </View>
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Button tone="inverse" size="lg" fullWidth icon="scan" onPress={onNext}>
          Scan next visitor
        </Button>
        <Tappable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Done"
          style={[styles.done, styles.centred]}
        >
          <Text variant="bodyStrong" style={{ color: ink }}>
            Done
          </Text>
        </Tappable>
      </View>
    </SafeAreaView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <Divider />
      <View style={styles.detail}>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Text variant="bodyStrong" style={[styles.flex1, styles.detailValue]}>
          {value}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  name: { marginTop: 4, marginBottom: 12 },
  iconCircle: { width: 56, height: 56, borderRadius: radiusRoles.pill },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 16,
  },
  detailValue: { textAlign: 'right' },
  cameraBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 12,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraFoot: { paddingBottom: 16, paddingHorizontal: 32, gap: 4 },
  typeCode: { alignItems: 'center', paddingBottom: 32 },
  checking: {
    marginTop: 32,
    borderRadius: radiusRoles.card,
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 8,
  },
  frame: { width: SCAN_FRAME, height: SCAN_FRAME },
  corner: { position: 'absolute', width: CORNER, height: CORNER },
  resultIcon: { width: 96, height: 96, borderRadius: radiusRoles.pill, borderWidth: 3 },
  done: { minHeight: 48 },
});
