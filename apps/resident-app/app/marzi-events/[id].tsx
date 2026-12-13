import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, Linking, Platform, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { STATE_COPY } from '@marzi/ui-core';
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Heading,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { openWebPage } from '../../src/lib/links';
import {
  bookingAction,
  eventLongDate,
  priceLabel,
  relativeDay,
  type MarziBooking,
  type MarziEventDetail,
} from '../../src/lib/marzi-events';
import {
  bookMarziEvent,
  bookingProblem,
  fetchMarziEvent,
  getBookingLink,
  type BookingProblem,
} from '../../src/lib/marzi-events-api';

/** Longer than this, "About" opens collapsed with "Show more". */
const ABOUT_PREVIEW_CHARS = 280;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="body" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

/** Shown once a booking made here succeeds, as on the Marzi website. */
function BookingConfirmed({ event, booking }: { event: MarziEventDetail; booking: MarziBooking }) {
  const ds = useDesignSystem();
  return (
    <Card variant="tinted" tint="success" testID="marzi-booking-confirmed">
      <View style={styles.confirmHead}>
        <Ionicons name="checkmark-circle" size={ds.sizes.iconLg} color={ds.tones.success.ink} />
        <Text variant="title2" accessibilityRole="header">
          Booking confirmed
        </Text>
      </View>
      <Text variant="body">
        Thanks for registering for {event.title}. Marzi will send you the details.
      </Text>
      <View style={styles.receipt}>
        <Row label="Booking ref." value={booking.bookingRef ?? '—'} />
        <Row label="Admits" value="1 person" />
        <Row label="Paid" value="Free" />
      </View>
    </Card>
  );
}

/** A booking made earlier — here or on the Marzi website. */
function BookedPanel({ bookingRef }: { bookingRef: string | null }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.booked}>
      <View style={[styles.tick, { backgroundColor: ds.tones.success.surface }]}>
        <Ionicons name="checkmark" size={ds.sizes.iconMd} color={ds.tones.success.ink} />
      </View>
      <View style={styles.flex}>
        <Text variant="headline">You&apos;re booked</Text>
        {bookingRef ? (
          <Text variant="body" tone="muted">
            Booking ref. <Text weight={700}>{bookingRef}</Text>
          </Text>
        ) : (
          <Text variant="body" tone="muted">
            Marzi will send you the details.
          </Text>
        )}
      </View>
    </View>
  );
}

function Price({ event }: { event: MarziEventDetail }) {
  const price = priceLabel(event);
  if (!price) return null;
  return (
    <View style={styles.price}>
      {price.from ? (
        <Text variant="caption" tone="muted">
          From
        </Text>
      ) : null}
      <Text variant="title2" weight={800}>
        {price.amount}
      </Text>
      {price.note ? (
        <Text variant="caption" tone="primary">
          {price.note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One Marzi event, and booking it. A free, single-ticket event books here in
 * one step, as the resident. A paid one opens its register page on the Marzi
 * website, where it is booked and paid for — this app takes no payment.
 */
export default function MarziEventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [booking, setBooking] = useState<MarziBooking | null>(null);
  const [problem, setProblem] = useState<BookingProblem | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  // A paid event's signed link is being asked for. The ref stops a second tap
  // before the busy state has rendered.
  const [minting, setMinting] = useState(false);
  const mintingRef = useRef(false);

  const query = useQuery({
    queryKey: ['marzi-event', id],
    queryFn: () => fetchMarziEvent(String(id)),
    enabled: Boolean(id),
    // Always fresh when the app comes back to the front — whether a booking
    // was made on the Marzi website is exactly what the resident returns for.
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const { refetch } = query;

  // Back from the Marzi website: show a booking made there, here and on the
  // list. iOS resolves openBrowserAsync when its sheet closes; Android
  // resolves at once, so there the return is the app becoming active again.
  const awayOnWebsite = useRef(false);
  const refreshAfterWebsite = useCallback(() => {
    void refetch();
    void qc.invalidateQueries({ queryKey: ['marzi-events'] });
  }, [qc, refetch]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && awayOnWebsite.current) {
        awayOnWebsite.current = false;
        refreshAfterWebsite();
      }
    });
    return () => sub.remove();
  }, [refreshAfterWebsite]);

  const book = useMutation({
    mutationFn: () => bookMarziEvent(String(id)),
    onSuccess: (result) => {
      setBooking(result);
      setProblem(null);
      // The cached event says booked, so a refetch can never show "Book" again.
      qc.setQueryData<MarziEventDetail>(['marzi-event', id], (old) =>
        old ? { ...old, booked: true, bookingRef: result.bookingRef ?? old.bookingRef } : old,
      );
      void qc.invalidateQueries({ queryKey: ['marzi-events'] });
    },
    onError: (err) => {
      const next = bookingProblem(err);
      setProblem(next);
      // The event changed under the resident (full, priced, closed): show it fresh.
      if (next.refetch) void refetch();
    },
  });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/marzi'));
  const header = <ScreenHeader title="Marzi event" onBack={goBack} />;

  // Only a first load that failed replaces the page. A failed refresh keeps
  // what is on screen (a "Booking confirmed" included) under a banner.
  if (!query.data) {
    if (query.isPending && id) {
      return (
        <Screen header={header}>
          <Skeleton width="100%" height={220} radius={radiusRoles.card} />
          <Skeleton width="85%" height={ds.sizes.font3xl} />
          <Skeleton width="60%" height={ds.sizes.fontBase} />
        </Screen>
      );
    }
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void refetch()} />
      </Screen>
    );
  }

  const event = query.data;
  const action = booking || event.booked ? 'booked' : bookingAction(event);
  const longDate = eventLongDate(event.startsAt);
  const soon = relativeDay(event.startsAt);
  const place = [event.venue, event.address].filter(Boolean).join(', ');
  const fewLeft =
    !event.soldOut && event.seatsLeft !== null && event.seatsLeft > 0 && event.seatsLeft <= 10
      ? event.seatsLeft
      : null;

  const openWebsite = async (url: string = event.bookingUrl) => {
    awayOnWebsite.current = true;
    await openWebPage(url);
    if (Platform.OS === 'ios') {
      // iOS: the sheet has closed and the app never left the front.
      awayOnWebsite.current = false;
      refreshAfterWebsite();
    }
  };

  /**
   * A paid event: its register page on marzi.life, already signed in. If the
   * signed link can't be had (no key, a test number, Marzi down) the plain
   * register page still books — the resident signs in there.
   */
  const openSignedIn = async () => {
    if (mintingRef.current) return;
    mintingRef.current = true;
    setMinting(true);
    let url = event.bookingUrl;
    try {
      const link = await getBookingLink(event.id);
      if (link.url.startsWith('https://')) url = link.url;
    } catch (err) {
      // Never the link itself: it signs the resident in.
      console.warn('[marzi-events] no signed booking link; opening the plain page', {
        code: (err as { code?: unknown } | null)?.code,
      });
    }
    try {
      await openWebsite(url);
    } finally {
      mintingRef.current = false;
      setMinting(false);
    }
  };

  const openMaps = (url: string) => {
    Linking.openURL(url).catch(() =>
      setProblem({
        message: "Couldn't open the map. Please try again.",
        refetch: false,
        offerWebsite: false,
        websiteUrl: null,
      }),
    );
  };

  let actionButton: ReactNode = null;
  if (action === 'book-in-app') {
    actionButton = (
      <Button onPress={() => setConfirming(true)} loading={book.isPending}>
        Book my seat
      </Button>
    );
  } else if (action === 'book-on-website') {
    actionButton = (
      <Button onPress={() => void openSignedIn()} loading={minting}>
        Book on Marzi website
      </Button>
    );
  } else if (action === 'sold-out') {
    actionButton = (
      <Button onPress={() => undefined} disabled>
        Sold out
      </Button>
    );
  } else if (action === 'closed') {
    actionButton = (
      <Button onPress={() => undefined} disabled>
        Booking closed
      </Button>
    );
  }

  const problemBanner = problem ? (
    <Banner
      tone="danger"
      title={problem.message}
      action={
        problem.offerWebsite && action !== 'book-on-website'
          ? {
              label: 'Book on Marzi website',
              onPress: () => void openWebsite(problem.websiteUrl ?? event.bookingUrl),
            }
          : undefined
      }
      onDismiss={() => setProblem(null)}
    />
  ) : null;

  let footer: ReactNode;
  if (booking) {
    footer = <Button onPress={goBack}>Back to Marzi events</Button>;
  } else if (action === 'booked') {
    footer = (
      <>
        {problemBanner}
        <BookedPanel bookingRef={event.bookingRef} />
      </>
    );
  } else {
    footer = (
      <>
        {problemBanner}
        <View style={styles.bar}>
          <Price event={event} />
          <View style={styles.flex}>{actionButton}</View>
        </View>
        {action === 'book-on-website' ? (
          <Text variant="caption" tone="muted" style={styles.center}>
            You&apos;ll pay securely on the Marzi website. You&apos;re already signed in.
          </Text>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void refetch()}
      refreshing={query.isRefetching}
    >
      {query.isError ? (
        <Banner
          tone="warning"
          title={STATE_COPY.stale}
          action={{ label: STATE_COPY.retry, onPress: () => void refetch() }}
        />
      ) : null}
      {booking ? <BookingConfirmed event={event} booking={booking} /> : null}

      <View style={[styles.hero, { backgroundColor: ds.colors.band }]}>
        {event.imageUrl ? (
          <Image
            source={{ uri: event.imageUrl }}
            style={styles.heroImage}
            resizeMode="cover"
            accessible={false}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <Ionicons
            name="sparkles-outline"
            size={ds.sizes.iconXl}
            color={ds.colors['primary-ink']}
          />
        )}
      </View>

      <View style={styles.titleBlock}>
        <View style={styles.badges}>
          {event.eyebrow ? <Badge>{event.eyebrow}</Badge> : null}
          {event.badge && !event.soldOut ? <Badge>{event.badge}</Badge> : null}
          {event.soldOut ? <Badge tone="neutral">Sold out</Badge> : null}
          {fewLeft ? (
            <Badge tone="warning">{`Only ${fewLeft} ${fewLeft === 1 ? 'seat' : 'seats'} left`}</Badge>
          ) : null}
        </View>
        <Text variant="title1" accessibilityRole="header">
          {event.title}
        </Text>
        {event.tagline ? (
          <Text variant="bodyStrong" tone="primary">
            {event.tagline}
          </Text>
        ) : null}
        {longDate ? (
          <View style={styles.fact}>
            <Ionicons
              name="calendar-outline"
              size={ds.sizes.iconSm}
              color={ds.colors['muted-foreground']}
            />
            <Text variant="body" style={styles.flex}>
              {longDate}
              {soon ? (
                <Text variant="body" tone="emphasis" weight={700}>
                  {`  ·  ${soon}`}
                </Text>
              ) : null}
            </Text>
          </View>
        ) : null}
      </View>

      {place ? (
        <Card variant="flat">
          <View style={styles.venue}>
            <View style={[styles.pin, { backgroundColor: ds.colors.muted }]}>
              <Ionicons name="location" size={ds.sizes.iconMd} color={ds.colors.emphasis} />
            </View>
            <View style={styles.flex}>
              {event.venue ? <Text variant="bodyStrong">{event.venue}</Text> : null}
              {event.address ? (
                <Text variant="body" tone="muted">
                  {event.address}
                </Text>
              ) : null}
            </View>
          </View>
          {event.mapsUrl ? (
            <View style={styles.directions}>
              <Button tone="outline" onPress={() => openMaps(event.mapsUrl!)}>
                Get directions
              </Button>
            </View>
          ) : null}
        </Card>
      ) : null}

      {event.about ? (
        <View style={styles.about}>
          <Heading level={2}>About this event</Heading>
          <Text variant="body" numberOfLines={aboutOpen ? undefined : 6}>
            {event.about}
          </Text>
          {event.about.length > ABOUT_PREVIEW_CHARS ? (
            <TextLink onPress={() => setAboutOpen((open) => !open)}>
              {aboutOpen ? 'Show less' : 'Show more'}
            </TextLink>
          ) : null}
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title="Book a seat?"
        body={[event.title, longDate, place].filter(Boolean).join('\n')}
        confirmLabel="Yes, book my seat"
        cancelLabel="Not now"
        onConfirm={() => {
          setConfirming(false);
          setProblem(null);
          book.mutate();
        }}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  hero: {
    aspectRatio: 3 / 2,
    borderRadius: radiusRoles.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  titleBlock: {
    gap: 8,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  venue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pin: {
    width: 46,
    height: 46,
    borderRadius: radiusRoles.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  directions: {
    marginTop: 12,
  },
  about: {
    gap: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  price: {
    minWidth: 88,
  },
  booked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tick: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  receipt: {
    marginTop: 12,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
});
