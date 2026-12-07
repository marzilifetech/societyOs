import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatWhen, type StatusTone } from '@marzi/ui-core';
import {
  Button,
  Card,
  ConfirmDialog,
  ListRow,
  MediaCard,
  Section,
  Skeleton,
  StatusChip,
  Tappable,
  Text,
  TextLink,
  useDesignSystem,
  type DesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { SeniorModePrompt } from '../../src/components/home/SeniorModePrompt';
import { useCancelServiceRequest } from '../../src/hooks/useServiceRequest';
import { api } from '../../src/lib/api';
import { openCarePortal } from '../../src/lib/care-portal';
import { eventCategoryMeta, splitEvents } from '../../src/lib/events';
import {
  CARE_PORTAL_ENABLED,
  HEALTH_ENABLED,
  UNFINISHED_SCREENS_ENABLED,
} from '../../src/lib/features';
import { eventWhen, relativeDay, type MarziEventPage } from '../../src/lib/marzi-events';
import { fetchMarziEvents } from '../../src/lib/marzi-events-api';
import { firstNameOf } from '../../src/lib/names';
import { useAuthStore } from '../../src/store/auth.store';

type IoniconName = keyof typeof Ionicons.glyphMap;

type ResidentProfile = { user?: { name?: string }; flat?: { block: string; number: string } };
type ServiceRequestSummary = {
  id: string;
  category: string;
  description: string;
  status: string;
  createdAt?: string;
  /** First assigned staff member (StaffMember with its user). */
  assignedTo?: { user?: { name?: string } } | null;
};
type PinnedNotice = { id: string; title: string; body: string; isPinned: boolean };
type SocietyEvent = { id: string; title: string; category: string; eventDate: string };

const DISMISSED_PINNED_KEY = 'dismissed_pinned_notice_ids';

/** A tile's colour: a status tone, or the brand (maroon on cream). */
type TileLook = StatusTone | 'brand';

// `soon` marks a destination that currently renders the Coming Soon screen.
// Without the badge the grid promises working features and quietly dead-ends
// on two of them, which reads as the app being broken rather than unreleased.
type QuickAction = {
  icon: IoniconName;
  label: string;
  route: string;
  look: TileLook;
  soon?: boolean;
};
const ALL_QUICK_ACTIONS: QuickAction[] = [
  { icon: 'people', label: 'Visitor', route: '/visitor/new', look: 'progress' },
  // Opens the web Care portal (doctors, appointments & more) already signed-in
  // via a one-time handoff — see openCarePortal(). Neutrally named on purpose.
  // 'PLUS' is gated by CARE_PORTAL_ENABLED (off on iOS) — see src/lib/features.ts.
  ...(CARE_PORTAL_ENABLED
    ? [{ icon: 'add-circle', label: 'PLUS', route: 'care-portal', look: 'brand' } as QuickAction]
    : []),
  // 'Medical' is gated by HEALTH_ENABLED (Play health-policy) — see src/lib/features.ts.
  ...(HEALTH_ENABLED
    ? [{ icon: 'medkit', label: 'Medical', route: '/medical', look: 'danger' } as QuickAction]
    : []),
  { icon: 'restaurant', label: 'Canteen', route: '/canteen', look: 'info' },
  // Bills and dues only — maintenance is paid at the society office.
  { icon: 'receipt', label: 'Maintenance', route: '/maintenance', look: 'brand' },
  { icon: 'chatbubble-ellipses', label: 'Complaints', route: '/complaints', look: 'progress' },
  { icon: 'airplane', label: 'Travel', route: '/travel', look: 'success', soon: true },
  { icon: 'home', label: 'Property', route: '/property', look: 'danger', soon: true },
  { icon: 'help-circle', label: 'Concierge', route: '/help-requests', look: 'info' },
  { icon: 'construct', label: 'Services', route: '/(tabs)/services', look: 'warning' },
  { icon: 'calendar', label: 'Events', route: '/(tabs)/events', look: 'brand' },
  { icon: 'megaphone', label: 'Notices', route: '/(tabs)/notices', look: 'info' },
  { icon: 'stats-chart', label: 'Polls', route: '/(tabs)/notices?tab=polls', look: 'success' },
];
// "SOON" placeholder tiles are gated by UNFINISHED_SCREENS_ENABLED (off on iOS).
const QUICK_ACTIONS = ALL_QUICK_ACTIONS.filter((a) => UNFINISHED_SCREENS_ENABLED || !a.soon);
/** Invisible tiles that fill the grid's last row out to three. */
const TILE_SPACERS = ['spacer-1', 'spacer-2'].slice(0, (3 - (QUICK_ACTIONS.length % 3)) % 3);

const SR_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Under Review', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'info' },
  IN_PROGRESS: { label: 'In Progress', tone: 'progress' },
  ON_HOLD: { label: 'On Hold', tone: 'warning' },
};
const ACTIVE_STATUSES = Object.keys(SR_STATUS);

/** How many upcoming society events Home lists before "See all". */
const COMING_UP_COUNT = 3;
/** How many Marzi events the rail carries. */
const MARZI_RAIL_COUNT = 6;

function tileColours(ds: DesignSystem, look: TileLook): { bg: string; fg: string } {
  if (look === 'brand') return { bg: ds.colors.band, fg: ds.colors['primary-ink'] };
  return { bg: ds.tones[look].surface, fg: ds.tones[look].ink };
}

/** When a request was raised, in India time: "Today, 9:14 am", "26 Oct 2025, 9:14 am". */
function raisedAt(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatWhen(d);
}

/** "PEST_CONTROL" / "plumbing" → "Pest control" / "Plumbing". */
function categoryLabel(category: string): string {
  const words = category.toLowerCase().replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A Home section: a title (a screen-reader heading), an optional link, then its content. */
function HomeSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  const ds = useDesignSystem();
  return (
    <View style={[styles.section, { paddingHorizontal: ds.sizes.screenPadding }]}>
      <View style={styles.sectionHead}>
        <Text variant="title2" accessibilityRole="header" style={styles.shrink}>
          {title}
        </Text>
        {action ? (
          <TextLink onPress={action.onPress} chevron>
            {action.label}
          </TextLink>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function QuickActionTile({ action }: { action: QuickAction }) {
  const ds = useDesignSystem();
  const { bg, fg } = tileColours(ds, action.look);
  return (
    <Tappable
      onPress={() =>
        action.route === 'care-portal' ? openCarePortal() : router.push(action.route)
      }
      accessibilityRole="button"
      accessibilityLabel={action.soon ? `${action.label}, coming soon` : action.label}
      style={[
        styles.tile,
        { backgroundColor: ds.colors.card, borderColor: ds.colors['card-border'] },
        action.soon && styles.tileSoon,
      ]}
      // A slight press-down: the tile visibly "takes" the tap.
      pressedStyle={styles.tilePressed}
    >
      {action.soon ? (
        <View style={[styles.soon, { backgroundColor: ds.colors.muted }]}>
          <Text variant="overline" tone="muted">
            Soon
          </Text>
        </View>
      ) : null}
      <View style={[styles.tileIcon, { backgroundColor: bg }]}>
        <Ionicons name={action.icon} size={ds.sizes.iconLg} color={fg} />
      </View>
      <Text
        variant="label"
        style={styles.tileLabel}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {action.label}
      </Text>
    </Tappable>
  );
}

export default function HomeScreen() {
  const ds = useDesignSystem();
  // Known from sign-in, so the greeting is right on the very first frame
  // instead of reading "Hi, Resident" and then changing once /residents/me
  // answers — one of the visible "reloads" of Home at launch.
  const storedName = useAuthStore((s) => s.user?.name);
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: profile,
    isPending: profilePending,
    refetch: refetchProfile,
  } = useQuery<ResidentProfile>({
    queryKey: ['resident-profile'],
    queryFn: () => api.get<ResidentProfile>('/residents/me'),
  });
  const {
    data: recentRequests,
    isPending: requestsPending,
    isError: requestsError,
    refetch: refetchRequests,
  } = useQuery<ServiceRequestSummary[]>({
    queryKey: ['my-service-requests'],
    queryFn: () => api.get<ServiceRequestSummary[]>('/service-requests/my'),
  });
  const { data: pinnedNotices } = useQuery<PinnedNotice[]>({
    queryKey: ['notices-pinned'],
    queryFn: () => api.get<PinnedNotice[]>('/notices?pinned=true&limit=1'),
  });
  // Lockscreen-style unread badge on the bell icon — counts NotificationLog rows
  // that haven't been read yet. Polls every 60s so the badge stays roughly fresh
  // without depending on websockets.
  const { data: unread } = useQuery<{ count: number }>({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api.get<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });
  // The Events tab's own query, so both read one cache.
  const { data: societyEvents, refetch: refetchEvents } = useQuery<SocietyEvent[]>({
    queryKey: ['events'],
    queryFn: () => api.get<SocietyEvent[]>('/events'),
  });
  // Marzi's events are a bonus on Home: when Marzi can't be reached the rail
  // is simply left out, and the Marzi tab says what went wrong.
  const { data: marzi, refetch: refetchMarzi } = useQuery<MarziEventPage>({
    queryKey: ['marzi-events', 'home'],
    queryFn: () => fetchMarziEvents(1),
    staleTime: 10 * 60_000,
  });
  const unreadInbox = unread?.count ?? 0;

  // Notification permission is not requested from Home. It is asked once by
  // NotificationOnboarding right after sign-in, using the OS dialog.

  const [dismissedPinnedIds, setDismissedPinnedIds] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_PINNED_KEY).then((raw) => {
      if (!raw) return;
      try {
        setDismissedPinnedIds(JSON.parse(raw));
      } catch {
        // A corrupt list only means a dismissed notice shows again.
      }
    });
  }, []);
  const visiblePinned = pinnedNotices?.find((n) => !dismissedPinnedIds.includes(n.id));
  const dismissPinned = async (id: string) => {
    const next = [...dismissedPinnedIds, id];
    setDismissedPinnedIds(next);
    await AsyncStorage.setItem(DISMISSED_PINNED_KEY, JSON.stringify(next));
  };

  const { confirmCancel, cancelDialog, pendingId: cancellingId } = useCancelServiceRequest();

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchProfile(), refetchRequests(), refetchEvents(), refetchMarzi()]);
    setRefreshing(false);
  };

  const firstName = firstNameOf(profile?.user?.name ?? storedName);
  const flatNo = profile?.flat ? `${profile.flat.block} - ${profile.flat.number}` : '';
  // A failed load must not read as "No active requests".
  const requestsFailed = requestsError && !recentRequests;
  const activeRequests = (recentRequests ?? [])
    .filter((r) => ACTIVE_STATUSES.includes(r.status))
    .slice(0, 3);
  const comingUp = splitEvents(societyEvents ?? []).upcoming.slice(0, COMING_UP_COUNT);
  const marziEvents = (marzi?.events ?? []).slice(0, MARZI_RAIL_COUNT);

  return (
    <View style={[styles.fill, { backgroundColor: ds.colors.background }]}>
      <SafeAreaView edges={['top']} style={styles.fill}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={ds.colors.primary}
            />
          }
        >
          {/* Greeting */}
          <View
            style={[
              styles.greeting,
              { paddingHorizontal: ds.sizes.screenPadding, backgroundColor: ds.colors.background },
            ]}
          >
            <View style={styles.fill}>
              <Text variant="title1" accessibilityRole="header">
                Hi, {firstName}
              </Text>
              {flatNo ? (
                <Tappable
                  onPress={() => router.push('/(tabs)/profile')}
                  accessibilityRole="button"
                  accessibilityLabel={`Flat ${flatNo}, open your profile`}
                  style={styles.flatLine}
                >
                  <Text variant="body" tone="muted">
                    Flat {flatNo}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={ds.sizes.iconSm}
                    color={ds.colors['muted-foreground']}
                  />
                </Tappable>
              ) : null}
              {!flatNo && profilePending ? (
                // Holds the flat line's place until the profile arrives, so
                // nothing below jumps when it does. The invisible text gives
                // it the real line height at any font size.
                <View
                  style={styles.flatSkeleton}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  testID="flat-skeleton"
                >
                  <Text variant="body" style={styles.invisible}>
                    Flat A - 000
                  </Text>
                  <View style={styles.overlay}>
                    <Skeleton width={96} height={12} radius={6} />
                  </View>
                </View>
              ) : null}
            </View>
            <Tappable
              onPress={() => router.push('/notifications')}
              accessibilityRole="button"
              accessibilityLabel={
                unreadInbox > 0 ? `Notifications, ${unreadInbox} unread` : 'Notifications'
              }
              style={[
                styles.bell,
                {
                  width: ds.sizes.touchTarget,
                  height: ds.sizes.touchTarget,
                  borderRadius: ds.sizes.touchTarget / 2,
                  backgroundColor: ds.colors.card,
                  borderColor: ds.colors['card-border'],
                },
              ]}
            >
              <Ionicons
                name="notifications-outline"
                size={ds.sizes.iconMd}
                color={ds.colors.foreground}
              />
              {unreadInbox > 0 && (
                <View style={[styles.badge, { backgroundColor: ds.colors.emphasis }]}>
                  <Text
                    variant="caption"
                    style={[styles.badgeText, { color: ds.colors['emphasis-foreground'] }]}
                  >
                    {unreadInbox > 99 ? '99+' : unreadInbox}
                  </Text>
                </View>
              )}
            </Tappable>
          </View>

          {/* Pinned notice */}
          {visiblePinned && (
            <View style={[styles.block, { paddingHorizontal: ds.sizes.screenPadding }]}>
              <Card variant="tinted" tint="warning">
                <View style={styles.row}>
                  <Ionicons name="megaphone" size={ds.sizes.iconMd} color={ds.tones.warning.ink} />
                  <Tappable
                    style={styles.fill}
                    onPress={() => router.push('/(tabs)/notices')}
                    accessibilityRole="button"
                    accessibilityLabel={`Pinned notice: ${visiblePinned.title}`}
                  >
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {visiblePinned.title}
                    </Text>
                    <Text variant="caption" tone="muted" numberOfLines={2}>
                      {visiblePinned.body}
                    </Text>
                  </Tappable>
                  <Tappable
                    onPress={() => dismissPinned(visiblePinned.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Hide this notice"
                    hitSlop={12}
                  >
                    <Ionicons
                      name="close"
                      size={ds.sizes.iconSm}
                      color={ds.colors['muted-foreground']}
                    />
                  </Tappable>
                </View>
              </Card>
            </View>
          )}

          {/* Emergency SOS */}
          <View style={[styles.sos, { paddingHorizontal: ds.sizes.screenPadding }]}>
            <Card
              variant="tinted"
              tint="danger"
              padding="lg"
              onPress={() => router.push('/medical/sos')}
              accessibilityLabel="Emergency SOS - alert security and responders"
            >
              <View style={styles.row}>
                <View style={styles.fill}>
                  <Text variant="title3" style={{ color: ds.tones.danger.ink }}>
                    Emergency SOS
                  </Text>
                  <Text variant="body" tone="muted">
                    Tap to alert security & responders
                  </Text>
                </View>
                <View
                  style={[
                    styles.sosButton,
                    {
                      width: ds.sizes.touchTargetLg,
                      height: ds.sizes.touchTargetLg,
                      borderRadius: ds.sizes.touchTargetLg / 2,
                      backgroundColor: ds.colors.destructive,
                    },
                  ]}
                >
                  <Text
                    variant="label"
                    style={[styles.sosText, { color: ds.colors['destructive-foreground'] }]}
                  >
                    SOS
                  </Text>
                </View>
              </View>
            </Card>
          </View>

          {/* Asked once: bigger text and buttons? Nothing once answered. */}
          <SeniorModePrompt style={[styles.sos, { paddingHorizontal: ds.sizes.screenPadding }]} />

          {/* Your requests — what needs the resident comes first */}
          <HomeSection
            title="Your requests"
            action={
              activeRequests.length > 0
                ? { label: 'See all', onPress: () => router.push('/(tabs)/services') }
                : undefined
            }
          >
            {requestsFailed ? (
              <ErrorCard
                message="Your requests couldn't be loaded. Please try again — your requests are safe."
                onRetry={() => refetchRequests()}
              />
            ) : null}
            {!requestsFailed && requestsPending ? (
              // Not "No active requests": saying there are none before we know
              // is wrong, and the card then visibly changes once they load.
              <Card>
                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel="Loading your requests"
                  testID="active-requests-loading"
                  style={styles.loading}
                >
                  <Skeleton width="60%" height={16} />
                  <Skeleton width="90%" height={12} />
                </View>
              </Card>
            ) : null}
            {!requestsPending &&
              !requestsFailed &&
              (activeRequests.length === 0 ? (
                <Card variant="flat">
                  <View style={styles.row}>
                    <Ionicons
                      name="checkmark-circle"
                      size={ds.sizes.iconMd}
                      color={ds.tones.success.ink}
                    />
                    <Text variant="body" tone="muted">
                      No active requests
                    </Text>
                  </View>
                </Card>
              ) : (
                <View style={{ gap: ds.sizes.sectionGap }}>
                  {activeRequests.map((r) => {
                    const s = SR_STATUS[r.status] ?? { label: r.status, tone: 'neutral' as const };
                    const who = r.assignedTo?.user?.name;
                    const when = raisedAt(r.createdAt);
                    return (
                      <Card key={r.id} padding="lg">
                        <View style={styles.requestHead}>
                          <Text variant="headline" style={styles.fill}>
                            {categoryLabel(r.category)}
                          </Text>
                          <StatusChip tone={s.tone}>{s.label}</StatusChip>
                        </View>
                        {when || who ? (
                          <View style={styles.meta}>
                            <Ionicons
                              name="calendar-outline"
                              size={ds.sizes.iconSm}
                              color={ds.colors['muted-foreground']}
                            />
                            <Text variant="caption" tone="muted" numberOfLines={1}>
                              {[when, who].filter(Boolean).join('  •  ')}
                            </Text>
                          </View>
                        ) : null}
                        <Text variant="body" tone="muted" numberOfLines={2} style={styles.desc}>
                          {r.description}
                        </Text>
                        <View style={styles.actions}>
                          <View style={styles.fill}>
                            <Button
                              tone="outline"
                              onPress={() => confirmCancel(r.id)}
                              loading={cancellingId === r.id}
                              disabled={!!cancellingId}
                            >
                              Cancel
                            </Button>
                          </View>
                          <View style={styles.fill}>
                            <Button onPress={() => router.push(`/services/${r.id}`)}>Track</Button>
                          </View>
                        </View>
                      </Card>
                    );
                  })}
                </View>
              ))}
          </HomeSection>

          {/* Quick actions */}
          <HomeSection title="What would you like to do?">
            <View style={styles.grid}>
              {QUICK_ACTIONS.map((a) => (
                <QuickActionTile key={a.label} action={a} />
              ))}
              {/* Invisible spacers pad the final row to a multiple of 3 so that
                  `justifyContent: 'space-between'` left-aligns a partial last
                  row instead of stretching its items to the screen edges. The
                  action count changes with the feature flags, so it is computed. */}
              {TILE_SPACERS.map((key) => (
                <View key={key} style={styles.tileSpacer} />
              ))}
            </View>
          </HomeSection>

          {/* Coming up in the society — a cream band, as on the website */}
          {comingUp.length > 0 ? (
            <Section
              surface="band"
              title="Coming up"
              action={{
                label: 'See all events',
                onPress: () => router.push('/(tabs)/events'),
              }}
            >
              <Card padding="none">
                {comingUp.map((e, i) => {
                  const meta = eventCategoryMeta(e.category);
                  return (
                    <View
                      key={e.id}
                      style={
                        i > 0
                          ? {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderTopColor: ds.colors.border,
                            }
                          : null
                      }
                    >
                      <ListRow
                        title={e.title}
                        subtitle={[relativeDay(e.eventDate), eventWhen(e.eventDate)]
                          .filter(Boolean)
                          .join(' · ')}
                        leading={
                          <View style={[styles.eventIcon, { backgroundColor: meta.iconBg }]}>
                            <Ionicons
                              name={meta.icon as IoniconName}
                              size={ds.sizes.iconMd}
                              color={ds.colors['primary-ink']}
                            />
                          </View>
                        }
                        trailing="chevron"
                        onPress={() => router.push(`/events/${e.id}`)}
                      />
                    </View>
                  );
                })}
              </Card>
            </Section>
          ) : null}

          {/* From Marzi — Marzi's own events, as cards from the website */}
          {marziEvents.length > 0 ? (
            <HomeSection
              title="From Marzi"
              action={{
                label: 'See all Marzi events',
                onPress: () => router.push('/(tabs)/marzi'),
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[
                  styles.rail,
                  { paddingHorizontal: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
                ]}
                style={{ marginHorizontal: -ds.sizes.screenPadding }}
              >
                {marziEvents.map((e) => (
                  <View key={e.id} style={styles.railCard}>
                    <MediaCard
                      image={e.imageUrl ?? ''}
                      imageAlt=""
                      title={e.title}
                      tagline={eventWhen(e.startsAt) ?? undefined}
                      badge={relativeDay(e.startsAt) ?? undefined}
                      actionLabel="Explore"
                      onPress={() => router.push(`/marzi-events/${e.id}`)}
                    />
                  </View>
                ))}
              </ScrollView>
            </HomeSection>
          ) : null}
        </ScrollView>
      </SafeAreaView>
      <ConfirmDialog {...cancelDialog} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  section: { marginBottom: 28 },
  scroll: { paddingBottom: 28 },
  greeting: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 8,
    paddingBottom: 18,
  },
  flatLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, minHeight: 32 },
  flatSkeleton: { marginTop: 4, justifyContent: 'center' },
  invisible: { opacity: 0 },
  overlay: { position: 'absolute', left: 0, right: 0 },
  bell: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontWeight: '700', lineHeight: 16 },
  block: { marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sos: { marginBottom: 28 },
  sosButton: { alignItems: 'center', justifyContent: 'center' },
  sosText: { fontWeight: '800', letterSpacing: 1 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  loading: { gap: 10, paddingVertical: 8 },
  requestHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  desc: { marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  tile: {
    width: '31%',
    minHeight: 112,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  tilePressed: { transform: [{ scale: 0.96 }], opacity: 0.9 },
  tileSoon: { opacity: 0.6 },
  tileSpacer: { width: '31%' },
  tileIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { marginTop: 10, textAlign: 'center' },
  soon: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  eventIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: { paddingBottom: 8 },
  railCard: { width: 280 },
});
