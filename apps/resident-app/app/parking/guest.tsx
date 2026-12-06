import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Screen, ScreenHeader, TextField, useToast } from '@marzi/ui-native';

import { GUESTS_KEY } from '../../src/components/parking/parking';
import { plateKey, tidyPlate } from '../../src/components/vehicles/vehicle';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/parking'));

type Body = { vehiclePlate: string; visitorName?: string };

/**
 * Telling the gate a guest is coming by car, so security lets the car in.
 * There is no notes field: the server never kept what was typed there.
 */
export default function GuestParkingScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [plate, setPlate] = useState('');
  const [name, setName] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const save = useMutation<unknown, Error, Body>({
    mutationFn: (body) => api.post('/parking/guest', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: GUESTS_KEY });
      toast.show({ tone: 'success', message: `The gate knows to expect ${body.vehiclePlate}.` });
      back();
    },
  });

  const plateError =
    plateKey(plate).length < 4 ? 'Enter the car’s number plate, like MH 01 AB 1234.' : undefined;

  const submit = () => {
    setShowErrors(true);
    if (plateError) return;
    const visitorName = name.trim();
    save.mutate({ vehiclePlate: tidyPlate(plate), ...(visitorName ? { visitorName } : {}) });
  };

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="A guest’s car"
          subtitle="Security will let the car in when it arrives."
          onBack={back}
        />
      }
      footer={
        <Button
          icon="checkmark"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Tell the gate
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
      <TextField
        label="Guest’s name (optional)"
        value={name}
        onChangeText={setName}
        placeholder="Ravi Kumar"
        maxLength={60}
      />
      {save.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${save.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}
