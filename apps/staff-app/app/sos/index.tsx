import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { shadows } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { getPosition } from '../../src/lib/geo';
import i18nInstance from '../../src/lib/i18n';

const SOS_BUTTON = 176;

/**
 * Emergency / SOS, reachable from Profile (the Home FAB is "Add Entry").
 *
 *   1. The big button → POST /sos/staff with the current location, if one is
 *      to hand.
 *   2. Then an optional note on the same alert (PATCH /sos/:id/note).
 *      Skipping is fine: the alert has already reached the team.
 *
 * Location is never asked for here: a permission dialog must not stand
 * between a person in trouble and the alert.
 */
export default function SosScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const toast = useToast();

  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [alertId, setAlertId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const sendSos = async () => {
    if (sending) return;
    setSending(true);
    setFailed(false);
    try {
      // Best effort and strictly time-boxed. prompt: false: never a
      // permission dialog first (check-in asks for location earlier).
      // timeoutMs: a fix can hang indoors, which is where an SOS is likely
      // raised; a fast alert without a location beats a late one with it.
      const fix = await getPosition({ prompt: false, timeoutMs: 4000 });
      const body: { lat?: number; lng?: number } = {};
      if (fix.ok) {
        body.lat = fix.position.lat;
        body.lng = fix.position.lng;
      }
      const raw = await api.post<object>('/sos/staff', body);
      const alert = unwrapApiEnvelope<{ id: string }>(raw);
      setAlertId(alert.id);
      setNote('');
    } catch (err) {
      console.warn('[sos] alert not sent', err);
      // On screen, beside the button, until the next try: not a modal that
      // has to be dismissed before trying again.
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const closeNote = () => {
    setAlertId(null);
    setNote('');
  };

  const sendNote = async () => {
    const text = note.trim();
    if (!alertId || !text) {
      closeNote();
      return;
    }
    setSavingNote(true);
    try {
      await api.patch(`/sos/${alertId}/note`, { note: text });
      toast.show({
        message: `${t('home.alertNoteSentTitle')}. ${t('home.alertNoteSentBody')}`,
        tone: 'success',
      });
    } catch (err) {
      console.warn('[sos] note not sent', err);
      toast.show({
        message: `${t('home.alertNoteFailTitle')}. ${t('home.alertNoteFailBody')}`,
        tone: 'danger',
      });
    } finally {
      setSavingNote(false);
      closeNote();
    }
  };

  const red = ds.colors.destructive;
  const onRed = ds.colors['destructive-foreground'];

  return (
    <SafeAreaView
      testID="staff-sos"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Emergency SOS" />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
          ]}
        >
          {alertId ? (
            // Sent: say so first, then the optional note.
            <View style={styles.gap}>
              <Banner
                tone="success"
                title={t('home.sosModalTitle')}
                body={t('home.sosModalBody')}
              />
              <Card>
                <View style={styles.gap}>
                  <TextField
                    label={t('home.noteOptional')}
                    value={note}
                    onChangeText={setNote}
                    placeholder={t('home.sosNotePlaceholder')}
                    maxLength={2000}
                    multiline
                    lines={3}
                  />
                  <View style={styles.row}>
                    <View style={styles.flex1}>
                      <Button tone="outline" fullWidth onPress={closeNote}>
                        {t('home.skip')}
                      </Button>
                    </View>
                    <View style={styles.flex1}>
                      <Button
                        fullWidth
                        icon="send"
                        disabled={note.trim().length === 0}
                        loading={savingNote}
                        onPress={() => void sendNote()}
                      >
                        {t('home.sendNote')}
                      </Button>
                    </View>
                  </View>
                </View>
              </Card>
            </View>
          ) : (
            <>
              <View style={[styles.centred, styles.gapTight]}>
                <Text variant="title2" accessibilityRole="header" style={styles.centredText}>
                  Need help now?
                </Text>
                <Text variant="body" tone="muted" style={styles.centredText}>
                  Press the button to alert security and the office. Your location goes with it.
                </Text>
              </View>

              {failed ? (
                <Banner
                  tone="danger"
                  title={t('home.alertSosFailTitle')}
                  body={t('home.alertSosFailBody')}
                />
              ) : null}

              <View style={[styles.centred, styles.grow]}>
                <Tappable
                  onPress={() => void sendSos()}
                  disabled={sending}
                  accessibilityRole="button"
                  accessibilityLabel="Send SOS"
                  accessibilityHint="Alerts security and the office straight away"
                  accessibilityState={{ busy: sending, disabled: sending }}
                  style={[
                    styles.sos,
                    shadows.cardRaised,
                    { backgroundColor: red },
                    sending ? styles.busy : null,
                  ]}
                >
                  {sending ? (
                    <ActivityIndicator color={onRed} size="large" />
                  ) : (
                    <>
                      <Ionicons name="alert" size={56} color={onRed} />
                      <Text variant="title1" style={{ color: onRed }}>
                        SOS
                      </Text>
                    </>
                  )}
                </Tappable>
              </View>

              <Text variant="caption" tone="muted" style={styles.centredText}>
                {sending ? 'Sending your alert…' : 'Sends your location to the operations team.'}
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { flexGrow: 1 },
  grow: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24 },
  gap: { gap: 12 },
  gapTight: { gap: 6 },
  row: { flexDirection: 'row', gap: 12 },
  centred: { alignItems: 'center' },
  centredText: { textAlign: 'center' },
  busy: { opacity: 0.8 },
  sos: {
    width: SOS_BUTTON,
    height: SOS_BUTTON,
    borderRadius: SOS_BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
