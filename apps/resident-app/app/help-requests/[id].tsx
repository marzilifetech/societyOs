import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import {
  ScreenHeader,
  Display,
  RoundCard,
  PillButton,
  InfoRows,
  IconCircle,
  rd,
} from '../../src/components/ui';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';
import {
  conciergeStatus,
  conciergeStepIndex,
  conciergeTypeLabel,
  isConciergeCancelled,
  isConciergeCompleted,
} from '../../src/utils/concierge';

// Track Request screen — Figma "Staff Help Request-14.jpg" (Track Complaint frame)
// Vertical stepper: Requested (PENDING) → Assigned (ASSIGNED/ACCEPTED) →
// On the way (IN_PROGRESS) → Completed
// Request Details (InfoRows) + "Go Back" + "Cancel Request" (ghost red)
// Cancel → bottom-sheet → "Request Cancelled" success state
// POST /concierge-requests/:id/rate { rating, review? } — rate & review flow
// PATCH /concierge/:id/cancel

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
  /** Prisma Decimal — a string when set. */
  rating?: number | string | null;
};

type IoniconName = keyof typeof Ionicons.glyphMap;

const CATEGORY_ICONS: Record<string, IoniconName> = {
  'Package Pickup': 'cube-outline',
  'Heavy Lifting': 'barbell-outline',
  'Document Collect': 'document-text-outline',
  'Elderly Assist': 'accessibility-outline',
  'Minor Fix': 'construct-outline',
  'Other Help': 'help-circle-outline',
};

// Stepper step definitions matching Figma labels
type StepState = 'done' | 'active' | 'upcoming';
type Step = { key: string; label: string; subLabel?: string; time?: string };

const STEPPER_STEPS: Step[] = [
  { key: 'requested', label: 'Requested', subLabel: 'Help Requested' },
  { key: 'assigned', label: 'Assigned', subLabel: 'Being Assigned' },
  { key: 'on_the_way', label: 'On the way', subLabel: 'Staff Dispatched' },
  { key: 'completed', label: 'Completed', subLabel: 'Request Fulfilled' },
];

function fmtDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
}

const CANCEL_REASONS = [
  'No longer needed',
  'Issue resolved itself',
  'Incorrect category',
  'Duplicate request',
  'Other reason',
];

export default function TrackRequestScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelComments, setCancelComments] = useState('');
  const [phase, setPhase] = useState<'tracking' | 'cancelled' | 'rating' | 'rated'>('tracking');
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');

  const {
    data: request,
    isLoading,
    refetch,
  } = useQuery<HelpRequest>({
    queryKey: ['help-request', id],
    queryFn: () => api.get<HelpRequest>(`/concierge-requests/${id}`),
    enabled: !!id,
  });

  const cancelMutation = useMutation({
    mutationFn: (body: { reason?: string }) => api.patch(`/concierge/${id}/cancel`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['concierge-requests'] });
      qc.invalidateQueries({ queryKey: ['help-request', id] });
      setShowCancel(false);
      setPhase('cancelled');
    },
    onError: (err: any) => {
      setShowCancel(false);
      Alert.alert('Error', err?.message ?? 'Failed to cancel request. Please try again.');
    },
  });

  const rateMutation = useMutation({
    mutationFn: (body: { rating: number; review?: string }) =>
      api.post(`/concierge-requests/${id}/rate`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['concierge-requests'] });
      qc.invalidateQueries({ queryKey: ['help-request', id] });
      setPhase('rated');
    },
    onError: (err: any) => {
      Alert.alert('Error', err?.message ?? 'Failed to submit rating. Please try again.');
    },
  });

  const handleConfirmCancel = () => {
    const reason = [cancelReason, cancelComments.trim()].filter(Boolean).join(' — ');
    cancelMutation.mutate({ ...(reason ? { reason } : {}) });
  };

  const handleRate = () => {
    if (rating === 0) return;
    rateMutation.mutate({
      rating,
      ...(ratingComment.trim() ? { review: ratingComment.trim() } : {}),
    });
  };

  const backHome = () => router.replace('/help-requests' as any);

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenHeader title="Track Request" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: t.textMuted, fontSize: t.fontBase }}>Loading…</Text>
        </View>
      </View>
    );
  }

  if (!request) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenHeader title="Track Request" />
        <ErrorCard
          message="This request couldn't be loaded. Please try again — your request is safe."
          onRetry={() => refetch()}
        />
      </View>
    );
  }

  // Cancelled success state
  if (phase === 'cancelled') {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenHeader title="Track Request" />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: t.screenPadding,
          }}
        >
          <IconCircle size={80} bg={rd.crimsonSoft}>
            <Ionicons name="close-circle-outline" size={44} color={rd.crimson} />
          </IconCircle>
          <Display size="md" align="center" style={{ marginTop: 20, marginBottom: 10 }}>
            Request Cancelled
          </Display>
          <Text
            style={{
              textAlign: 'center',
              color: t.textMuted,
              fontSize: t.fontBase,
              lineHeight: t.fontBase * 1.6,
            }}
          >
            Your help request has been cancelled. Staff have been notified.
          </Text>
        </View>
        <SafeAreaView
          edges={['bottom']}
          style={{
            backgroundColor: palette.background,
            borderTopWidth: 1,
            borderTopColor: rd.cardBorder,
          }}
        >
          <View style={{ paddingHorizontal: t.screenPadding, paddingTop: 12, paddingBottom: 6 }}>
            <PillButton label="Back to Home" tone="dark" onPress={backHome} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Rating submitted success state
  if (phase === 'rated') {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenHeader title="Rate & Review" />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: t.screenPadding,
          }}
        >
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 44,
              backgroundColor: rd.greenSoft,
              borderWidth: 4,
              borderColor: 'rgba(46,158,91,0.3)',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 20,
            }}
          >
            <Ionicons name="checkmark" size={48} color={rd.green} />
          </View>
          <Display size="md" align="center" style={{ marginBottom: 10 }}>
            Rating Submitted
          </Display>
          <Text
            style={{
              textAlign: 'center',
              color: t.textMuted,
              fontSize: t.fontBase,
              lineHeight: t.fontBase * 1.6,
            }}
          >
            Thank you for your feedback! It helps us improve our service.
          </Text>
        </View>
        <SafeAreaView
          edges={['bottom']}
          style={{
            backgroundColor: palette.background,
            borderTopWidth: 1,
            borderTopColor: rd.cardBorder,
          }}
        >
          <View style={{ paddingHorizontal: t.screenPadding, paddingTop: 12, paddingBottom: 6 }}>
            <PillButton label="Back to Home" tone="dark" onPress={backHome} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Rate & review screen (triggered when completed)
  if (phase === 'rating') {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenHeader title="Rate & Review" />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={8}
        >
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: t.screenPadding,
              paddingTop: 24,
              paddingBottom: 24,
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ alignItems: 'center', marginBottom: 24 }}>
              <View
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 40,
                  backgroundColor: rd.greenSoft,
                  borderWidth: 4,
                  borderColor: 'rgba(46,158,91,0.3)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 16,
                }}
              >
                <Ionicons name="checkmark" size={44} color={rd.green} />
              </View>
              <Display size="md" align="center" style={{ marginBottom: 6 }}>
                Service Completed
              </Display>
              <Text style={{ textAlign: 'center', color: t.textMuted, fontSize: t.fontSm }}>
                How was your experience?
              </Text>
            </View>

            <Text
              style={{
                fontSize: t.fontBase,
                fontWeight: '700',
                color: t.textPrimary,
                marginBottom: 14,
              }}
            >
              Rate your experience
            </Text>
            <View
              style={{ flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 24 }}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRating(star)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={36}
                    color={star <= rating ? '#F59E0B' : t.textMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text
              style={{
                fontSize: t.fontBase,
                fontWeight: '700',
                color: t.textPrimary,
                marginBottom: 8,
              }}
            >
              Comments <Text style={{ fontWeight: '400', color: t.textMuted }}>(Optional)</Text>
            </Text>
            <TextInput
              value={ratingComment}
              onChangeText={setRatingComment}
              placeholder="Share your experience..."
              placeholderTextColor={t.textMuted}
              multiline
              textAlignVertical="top"
              maxLength={500}
              style={{
                minHeight: 100,
                borderRadius: rd.radiusInput,
                borderWidth: 1,
                borderColor: rd.cardBorder,
                backgroundColor: palette.card,
                paddingHorizontal: 16,
                paddingVertical: 14,
                fontSize: t.fontBase,
                color: t.textPrimary,
              }}
            />
          </ScrollView>
        </KeyboardAvoidingView>
        <SafeAreaView
          edges={['bottom']}
          style={{
            backgroundColor: palette.background,
            borderTopWidth: 1,
            borderTopColor: rd.cardBorder,
          }}
        >
          <View
            style={{
              paddingHorizontal: t.screenPadding,
              paddingTop: 12,
              paddingBottom: 6,
              gap: 10,
            }}
          >
            <PillButton
              label="Submit Rating"
              tone="dark"
              onPress={handleRate}
              loading={rateMutation.isPending}
              disabled={rating === 0 || rateMutation.isPending}
            />
            <PillButton label="Skip" tone="light" onPress={() => setPhase('rated')} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Main tracking view
  const typeLabel = request.category ?? conciergeTypeLabel(request.type);
  const stepIndex = conciergeStepIndex(request.status);
  const isCompleted = isConciergeCompleted(request.status);
  const isCancelledServer = isConciergeCancelled(request.status);
  const isActive = !isCompleted && !isCancelledServer;
  // The desk only lets a request be cancelled before someone takes it.
  const canCancel = String(request.status ?? '').toUpperCase() === 'PENDING';

  const detailRows = [
    { label: 'Status:', value: conciergeStatus(request.status).label },
    { label: 'Requested on:', value: fmtDate(request.createdAt ?? '') },
    { label: 'Request Type:', value: typeLabel },
    { label: 'Preferred Time:', value: request.preferredTime ?? 'Not specified' },
    { label: 'Staff:', value: request.staffName ?? 'Not Assigned' },
    ...(request.description ? [{ label: 'Description:', value: request.description }] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScreenHeader title="Track Request" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: t.screenPadding,
          paddingTop: 16,
          paddingBottom: 24,
        }}
      >
        {/* Category banner */}
        {request && (
          <RoundCard tone="gray" padding={t.cardPadding} style={{ marginBottom: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <IconCircle size={44} bg={rd.inkSoft}>
                <Ionicons
                  name={CATEGORY_ICONS[typeLabel] ?? 'help-circle-outline'}
                  size={22}
                  color={t.textSecondary}
                />
              </IconCircle>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: t.fontBase, fontWeight: '700', color: t.textPrimary }}>
                  {typeLabel}
                </Text>
                <Text style={{ fontSize: t.fontSm, color: t.textMuted, marginTop: 2 }}>
                  {fmtDate(request.createdAt)}
                </Text>
              </View>
            </View>
          </RoundCard>
        )}

        {/* Stepper */}
        <RoundCard tone="white" padding={t.cardPaddingLg} style={{ marginBottom: 16 }}>
          <Text
            style={{
              fontSize: t.fontBase,
              fontWeight: '700',
              color: t.textPrimary,
              marginBottom: 16,
            }}
          >
            Request Status
          </Text>
          {STEPPER_STEPS.map((step, i) => {
            const stepState: StepState =
              i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'upcoming';
            const isLast = i === STEPPER_STEPS.length - 1;
            return (
              <View key={step.key} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                {/* Left: circle + connector */}
                <View style={{ alignItems: 'center', marginRight: 14, width: 36 }}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor:
                        stepState === 'done'
                          ? rd.green
                          : stepState === 'active'
                            ? palette.card
                            : palette.muted,
                      borderWidth: stepState === 'active' ? 2 : 0,
                      borderColor: rd.green,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {stepState === 'done' ? (
                      <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                    ) : stepState === 'active' ? (
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          backgroundColor: rd.green,
                        }}
                      />
                    ) : null}
                  </View>
                  {!isLast && (
                    <View
                      style={{
                        width: 2,
                        height: 32,
                        backgroundColor: stepState === 'done' ? rd.green : rd.cardBorder,
                        marginTop: 4,
                      }}
                    />
                  )}
                </View>
                {/* Right: labels */}
                <View style={{ flex: 1, paddingBottom: isLast ? 0 : 32 }}>
                  <Text
                    style={{
                      fontSize: t.fontBase,
                      fontWeight: stepState === 'upcoming' ? '400' : '700',
                      color: stepState === 'upcoming' ? t.textMuted : t.textPrimary,
                      marginTop: 6,
                    }}
                  >
                    {step.label}
                  </Text>
                  {stepState !== 'upcoming' && step.subLabel ? (
                    <Text style={{ fontSize: t.fontSm, color: t.textMuted, marginTop: 2 }}>
                      {step.subLabel}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </RoundCard>

        {/* Request Details */}
        <RoundCard tone="white" padding={t.cardPaddingLg} style={{ marginBottom: 16 }}>
          <Text
            style={{
              fontSize: t.fontBase,
              fontWeight: '700',
              color: t.textPrimary,
              marginBottom: 16,
            }}
          >
            Request Details
          </Text>
          {detailRows.map((row, i) => (
            <View
              key={row.label}
              style={{
                flexDirection: row.label === 'Description:' ? 'column' : 'row',
                justifyContent: 'space-between',
                marginTop: i === 0 ? 0 : 14,
              }}
            >
              <Text style={{ color: t.textSecondary, fontSize: t.fontBase }}>{row.label}</Text>
              <Text
                style={{
                  color: t.textPrimary,
                  fontSize: t.fontBase,
                  fontWeight: '700',
                  textAlign: row.label === 'Description:' ? 'left' : 'right',
                  marginTop: row.label === 'Description:' ? 6 : 0,
                  flexShrink: 1,
                  marginLeft: row.label === 'Description:' ? 0 : 12,
                }}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </RoundCard>
      </ScrollView>

      {/* Footer */}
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
          {isCompleted && !request?.rating ? (
            <>
              <PillButton label="Rate Service" tone="dark" onPress={() => setPhase('rating')} />
              <PillButton label="Back to Home" tone="light" onPress={backHome} />
            </>
          ) : (
            <>
              <PillButton label="Back to Home" tone="dark" onPress={backHome} />
              {canCancel && (
                <PillButton
                  label="Cancel Request"
                  tone="ghost"
                  textColor={rd.crimson}
                  onPress={() => setShowCancel(true)}
                />
              )}
            </>
          )}
        </View>
      </SafeAreaView>

      {/* Cancel bottom-sheet */}
      <Modal
        visible={showCancel}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCancel(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setShowCancel(false)}
          />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <SafeAreaView
              edges={['bottom']}
              style={{
                backgroundColor: palette.background,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
              }}
            >
              <View
                style={{ paddingHorizontal: t.screenPadding, paddingTop: 24, paddingBottom: 8 }}
              >
                <Display size="md">Cancelling this Request?</Display>
                <Text
                  style={{ color: t.textMuted, fontSize: t.fontSm, marginTop: 6, marginBottom: 18 }}
                >
                  Please select a reason for cancellation
                </Text>
                <View style={{ gap: 10 }}>
                  {CANCEL_REASONS.map((reason) => {
                    const selected = cancelReason === reason;
                    return (
                      <TouchableOpacity
                        key={reason}
                        onPress={() => setCancelReason(reason)}
                        activeOpacity={0.85}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={{
                          minHeight: t.touchTarget,
                          borderRadius: rd.radiusPill,
                          paddingHorizontal: 18,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: selected ? rd.inkSoft : palette.muted,
                          borderWidth: selected ? 1.5 : 0,
                          borderColor: rd.ink,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: t.fontBase,
                            color: t.textPrimary,
                            fontWeight: selected ? '700' : '400',
                          }}
                        >
                          {reason}
                        </Text>
                        {selected ? (
                          <Ionicons name="checkmark" size={20} color={t.textPrimary} />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text
                  style={{
                    fontSize: t.fontSm,
                    fontWeight: '700',
                    color: t.textPrimary,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  Additional Comments{' '}
                  <Text style={{ color: t.textMuted, fontWeight: '400' }}>(optional)</Text>
                </Text>
                <TextInput
                  value={cancelComments}
                  onChangeText={setCancelComments}
                  placeholder="Describe why you're cancelling this..."
                  placeholderTextColor={t.textMuted}
                  multiline
                  textAlignVertical="top"
                  maxLength={500}
                  style={{
                    minHeight: 80,
                    borderRadius: rd.radiusInput,
                    borderWidth: 1,
                    borderColor: rd.cardBorder,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    fontSize: t.fontBase,
                    color: t.textPrimary,
                  }}
                />

                <View style={{ gap: 10, marginTop: 20 }}>
                  <PillButton
                    label="Yes, Cancel"
                    tone="danger"
                    onPress={handleConfirmCancel}
                    loading={cancelMutation.isPending}
                  />
                  <PillButton label="Dismiss" tone="light" onPress={() => setShowCancel(false)} />
                </View>
              </View>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}
