import { useTranslation } from 'react-i18next';

import { StatusChip } from '@marzi/ui-native';

import i18nInstance from '../../lib/i18n';

type Props = {
  meters: number | null;
  inside: boolean;
};

/** Where the guard is against the society's check-in perimeter. */
export function DistanceChip({ meters, inside }: Props) {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });

  if (meters == null) return null;
  if (inside) {
    return <StatusChip tone="success">{t('duty.distanceInSociety')}</StatusChip>;
  }
  const dist = meters > 999 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  return <StatusChip tone="warning">{t('duty.distanceAway', { distance: dist })}</StatusChip>;
}
