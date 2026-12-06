import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import {
  Banner,
  Button,
  ChipGroup,
  Screen,
  ScreenHeader,
  Stack,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import {
  VEHICLES_KEY,
  VEHICLE_TYPES,
  plateKey,
  tidyPlate,
  type Vehicle,
  type VehicleType,
} from '../../src/components/vehicles/vehicle';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/vehicles'));

/**
 * Adding a vehicle. The plate is saved tidied (capitals, single spaces), and
 * one already on the list is caught here; optional fields left empty are not
 * sent. Add says what is missing instead of sitting disabled.
 */
export default function AddVehicleScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [plate, setPlate] = useState('');
  const [type, setType] = useState<VehicleType>('CAR');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [colour, setColour] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  // Already loaded by the list; only to catch a plate registered twice.
  const existing = useQuery({
    queryKey: VEHICLES_KEY,
    queryFn: () => api.get<Vehicle[]>('/vehicles'),
  });

  const save = useMutation<unknown, Error, Record<string, string>>({
    mutationFn: (body) => api.post('/vehicles', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: VEHICLES_KEY });
      toast.show({ tone: 'success', message: `${body.plateNumber} added.` });
      back();
    },
  });

  const key = plateKey(plate);
  let plateError: string | undefined;
  if (key.length < 4) plateError = 'Enter the number plate, like MH 01 AB 1234.';
  else if (existing.data?.some((v) => plateKey(v.plateNumber) === key)) {
    plateError = 'This vehicle is already on your list.';
  }

  const submit = () => {
    setShowErrors(true);
    if (plateError) return;
    const extras = { make: make.trim(), model: model.trim(), color: colour.trim() };
    save.mutate({
      plateNumber: tidyPlate(plate),
      type,
      ...Object.fromEntries(Object.entries(extras).filter(([, v]) => v)),
    });
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Add a vehicle" onBack={back} />}
      footer={
        <Button
          icon="checkmark"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Add vehicle
        </Button>
      }
    >
      <TextField
        label="Number plate"
        value={plate}
        onChangeText={setPlate}
        placeholder="MH 01 AB 1234"
        maxLength={15}
        error={showErrors ? plateError : undefined}
      />

      <Stack gap="sm">
        <Text variant="bodyStrong">Type</Text>
        <ChipGroup
          accessibilityLabel="Type"
          options={VEHICLE_TYPES}
          value={[type]}
          onChange={(next) => next[0] && setType(next[0])}
        />
      </Stack>

      <TextField
        label="Make (optional)"
        value={make}
        onChangeText={setMake}
        placeholder="Honda"
        maxLength={40}
      />
      <TextField
        label="Model (optional)"
        value={model}
        onChangeText={setModel}
        placeholder="City"
        maxLength={40}
      />
      <TextField
        label="Colour (optional)"
        value={colour}
        onChangeText={setColour}
        placeholder="White"
        maxLength={30}
      />

      {save.isError ? (
        <Banner
          tone="danger"
          title="Not added"
          body={`${save.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}
