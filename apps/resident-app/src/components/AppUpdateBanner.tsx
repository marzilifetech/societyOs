import { AppUpdateBanner as Shared, type BannerPalette } from '@marzi/ui-native';

/**
 * Strangler shim. The implementation moved to @marzi/ui-native, where it is
 * shared with staff-app — the two copies had diverged by 20 lines: 16 of
 * comment text and these four colour values. Every piece of logic, every size
 * and every layout rule was identical.
 *
 * These are this app's CURRENT values, passed explicitly so the extraction
 * changes no pixels. Deleting this object adopts the shared `info` tone from
 * @marzi/tokens and is a four-line, isolated, reviewable visual change — which
 * is a better thing to hand a reviewer than a 97-line extraction that also
 * recolours a banner.
 */
const PALETTE: BannerPalette = {
  surface: '#EAF1FD',
  border: 'rgba(29,78,216,0.16)',
  ink: '#1D4ED8',
  iconBacking: '#FFFFFF',
  dismissInk: '#475569',
};

export function AppUpdateBanner({ url, message }: { url: string; message: string | null }) {
  return <Shared url={url} message={message} palette={PALETTE} />;
}
