import type { Ionicons } from '@expo/vector-icons';

import { vehicleTypeLabel } from '../../utils/labels';

export type VehicleType = 'CAR' | 'TWO_WHEELER' | 'SUV';

export type Vehicle = {
  id: string;
  plateNumber: string;
  make?: string | null;
  model?: string | null;
  color?: string | null;
  type: VehicleType | string;
};

export const VEHICLES_KEY = ['vehicles-my'] as const;

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'CAR', label: vehicleTypeLabel('CAR') },
  { value: 'TWO_WHEELER', label: vehicleTypeLabel('TWO_WHEELER') },
  { value: 'SUV', label: vehicleTypeLabel('SUV') },
];

export const vehicleIcon = (type: string): keyof typeof Ionicons.glyphMap =>
  type === 'TWO_WHEELER' ? 'bicycle-outline' : 'car-outline';

/** "  ka05 xy   9876 " → "KA05 XY 9876": the plate as people write it, tidied. */
export const tidyPlate = (plate: string) => plate.trim().replace(/\s+/g, ' ').toUpperCase();

/** A plate with its spacing ignored, to tell whether two are the same vehicle. */
export const plateKey = (plate: string) => plate.replace(/[\s-]/g, '').toUpperCase();

/** "Honda City · White · Car". */
export const vehicleSummary = (v: Vehicle) =>
  [[v.make, v.model].filter(Boolean).join(' '), v.color, vehicleTypeLabel(v.type)]
    .filter(Boolean)
    .join(' · ');
