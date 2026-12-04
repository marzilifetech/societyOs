import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, View } from 'react-native';

import { motionPresets, radiusRoles, shadows } from '@marzi/tokens/native';
import { Badge, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { dateBadge, eventWhen, priceLabel, type MarziEvent } from '../../lib/marzi-events';

type IoniconName = keyof typeof Ionicons.glyphMap;

/** One fact under the title: an icon and a line of text. */
function Fact({ icon, children }: { icon: IoniconName; children: string }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={ds.sizes.iconSm} color={ds.colors['muted-foreground']} />
      <Text variant="body" numberOfLines={1} style={styles.factText}>
        {children}
      </Text>
    </View>
  );
}

/**
 * A Marzi event as the Marzi website shows it: the photo with a date badge
 * and a status pill, the title, when and where, and the price beside a
 * "View details" pill. The whole card is one button.
 */
export function MarziEventCard({ event, onPress }: { event: MarziEvent; onPress: () => void }) {
  const ds = useDesignSystem();
  const date = dateBadge(event.startsAt);
  const when = eventWhen(event.startsAt);
  const price = priceLabel(event);
  const place = [event.venue, event.city].filter(Boolean).join(', ');
  let status: string | null = event.badge;
  let statusTone: 'success' | 'neutral' | 'primary' = 'primary';
  if (event.soldOut) {
    status = 'Sold out';
    statusTone = 'neutral';
  }
  if (event.booked) {
    status = 'Booked';
    statusTone = 'success';
  }
  const priceWords = price && (price.from ? `from ${price.amount}` : price.amount);
  const name = [event.title, when, place, status, priceWords].filter(Boolean).join(', ');

  return (
    <Tappable
      testID={`marzi-event-${event.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Opens the event"
      style={[
        styles.frame,
        { backgroundColor: ds.colors.card, borderColor: ds.colors['card-border'] },
        shadows.card,
      ]}
      pressedStyle={[shadows.cardRaised, styles.pressed]}
    >
      <View style={[styles.media, { backgroundColor: ds.colors.band }]}>
        {event.imageUrl ? (
          <Image
            source={{ uri: event.imageUrl }}
            style={styles.image}
            resizeMode="cover"
            accessible={false}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={styles.imageFallback}>
            <Ionicons
              name="sparkles-outline"
              size={ds.sizes.iconXl}
              color={ds.colors['primary-ink']}
            />
          </View>
        )}
        {date ? (
          <View style={[styles.dateBadge, { backgroundColor: ds.colors.card }, shadows.card]}>
            <Text variant="title3" weight={800}>
              {date.day}
            </Text>
            <Text variant="overline" tone="primary">
              {date.month}
            </Text>
          </View>
        ) : null}
        {status ? (
          <View style={styles.status}>
            <Badge tone={statusTone} onMedia={statusTone === 'primary'}>
              {status}
            </Badge>
          </View>
        ) : null}
      </View>

      <View style={[styles.body, { padding: ds.sizes.cardPadding }]}>
        {event.eyebrow ? (
          <Text variant="overline" tone="emphasis">
            {event.eyebrow}
          </Text>
        ) : null}
        <Text variant="title3" numberOfLines={2}>
          {event.title}
        </Text>
        {when ? <Fact icon="calendar-outline">{when}</Fact> : null}
        {place ? <Fact icon="location-outline">{place}</Fact> : null}

        <View style={[styles.footer, { borderTopColor: ds.colors.border }]}>
          <View style={styles.price}>
            {price?.from ? (
              <Text variant="caption" tone="muted">
                From
              </Text>
            ) : null}
            {price ? (
              <Text variant="title2" weight={800}>
                {price.amount}
              </Text>
            ) : null}
            {price?.note ? (
              <Text variant="caption" tone="primary">
                {price.note}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.cta,
              {
                backgroundColor: ds.colors.primary,
                minHeight: ds.sizes.touchTarget,
                paddingHorizontal: ds.sizes.cardPadding,
              },
            ]}
          >
            <Text variant="label" style={{ color: ds.colors['primary-foreground'] }}>
              View details
            </Text>
            <Ionicons
              name="chevron-forward"
              size={ds.sizes.iconSm}
              color={ds.colors['primary-foreground']}
            />
          </View>
        </View>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radiusRoles.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pressed: {
    transform: [{ scale: motionPresets.pressScale }],
  },
  // The website's card photo is 2:1.
  media: {
    aspectRatio: 2,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    minWidth: 52,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: radiusRoles.media,
    alignItems: 'center',
  },
  status: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  body: {
    gap: 6,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  factText: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  price: {
    flexShrink: 1,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radiusRoles.pill,
  },
});
