import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  focusWithKeyboard,
  IconButton,
  Tappable,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { PinDots } from '../../src/components/ui/PinDots';
import { PIN_LENGTH, WEAK_PINS, setPin } from '../../src/lib/pin';
import { useLockStore } from '../../src/store/lock.store';

/**
 * Choosing the PIN that unlocks the app. Drawn on the maroon band like the
 * lock screen (AppLock), so the PIN is set and later entered on the same
 * screen. One hidden input holds the digits; PinDots are what is seen.
 */
export default function PinSetupScreen() {
  const ds = useDesignSystem();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'create' | 'confirm'>('create');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hidden = useRef<TextInput | null>(null);

  const value = step === 'create' ? pin : confirm;
  const complete = value.length === PIN_LENGTH;
  const weak = step === 'create' && complete && WEAK_PINS.has(pin);

  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    if (error) setError(null);
    if (step === 'create') setPinValue(digits);
    else setConfirm(digits);
    if (digits.length === PIN_LENGTH) void swallow(() => Haptics.selectionAsync());
  };

  const handleNext = async () => {
    if (!complete) return;
    if (step === 'create') {
      setStep('confirm');
      setConfirm('');
      focusWithKeyboard(hidden);
      return;
    }
    if (confirm !== pin) {
      // Inline, and only the second entry is cleared: the old Alert had to be
      // dismissed and gave no hint which entry was wrong.
      setError('Those PINs are different. Enter the second one again.');
      setConfirm('');
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
      focusWithKeyboard(hidden);
      return;
    }
    setSaving(true);
    try {
      await setPin(pin);
      useLockStore.getState().setHasPin(true);
      useLockStore.getState().unlock();
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      router.replace('/(tabs)' as never);
    } catch (err) {
      console.warn('[pin-setup] could not save the PIN', err);
      setError('Your PIN could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const backToCreate = () => {
    setStep('create');
    setConfirm('');
    setError(null);
    focusWithKeyboard(hidden);
  };

  // A signed-in session must have a PIN, so Back cannot leave this screen (it
  // landed on the society picker with the session still live). On the
  // confirm step it steps back to choosing the PIN.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'confirm') backToCreate();
      return true;
    });
    return () => sub.remove();
  });

  const onBand = ds.colors['primary-foreground'];
  const onBandSoft = ds.colors['primary-band-foreground'];

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: ds.colors.primary }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.fill}
      >
        {/* Top-aligned: centred, the button sat under the number pad. */}
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.backRow, { minHeight: ds.sizes.touchTarget }]}>
            {step === 'confirm' ? (
              <View style={{ borderRadius: radiusRoles.pill, backgroundColor: onBand }}>
                <IconButton
                  icon="chevron-back"
                  accessibilityLabel="Back to choosing a PIN"
                  onPress={backToCreate}
                />
              </View>
            ) : null}
          </View>

          <View style={styles.heading}>
            <Text variant="title1" accessibilityRole="header" style={{ color: onBand }}>
              {step === 'create' ? 'Create a PIN' : 'Confirm your PIN'}
            </Text>
            <Text variant="body" style={{ color: onBandSoft }}>
              {step === 'create'
                ? 'Pick 4 digits. You will use them to unlock the app.'
                : 'Enter the same 4 digits once more.'}
            </Text>
          </View>

          <TextInput
            ref={hidden}
            // NativeWind's JSX wrapper drops a ref on RN 0.81's TextInput, so focus()
            // silently did nothing on a phone. Opt out: this field is styled with `style`.
            cssInterop={false}
            value={value}
            onChangeText={handleChange}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            autoFocus
            accessibilityLabel={step === 'create' ? 'Choose a 4-digit PIN' : 'Re-enter your PIN'}
            style={styles.hiddenInput}
          />

          <Tappable
            onPress={() => focusWithKeyboard(hidden)}
            accessibilityRole="button"
            accessibilityLabel="Edit PIN"
            style={[styles.dots, { minHeight: ds.sizes.touchTargetLg }]}
          >
            <PinDots length={PIN_LENGTH} filled={value.length} error={!!error} />
          </Tappable>

          {error ? <Banner tone="danger" title={error} testID="pin-setup-error" /> : null}
          {!error && weak ? (
            <Banner
              tone="warning"
              title="That PIN is easy to guess"
              body="A less obvious one keeps your account safer."
            />
          ) : null}

          <Button
            tone="inverse"
            size="lg"
            fullWidth
            onPress={() => void handleNext()}
            disabled={!complete}
            loading={saving}
          >
            {step === 'create' ? 'Next' : 'Save PIN'}
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backRow: { alignItems: 'flex-start' },
  content: { flexGrow: 1, paddingTop: 24, paddingBottom: 32 },
  heading: { gap: 8, marginBottom: 16 },
  dots: { justifyContent: 'center' },
  hiddenInput: { position: 'absolute', opacity: 0, height: 1, width: 1, top: -100 },
});
