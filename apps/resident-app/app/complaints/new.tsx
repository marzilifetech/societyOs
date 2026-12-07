import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Screen,
  ScreenHeader,
  SwitchRow,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { CategoryPicker } from '../../src/components/requests/CategoryGrid';
import { DRAFT_RESTORED_HINT, useDraft } from '../../src/hooks/useDraft';
import { api } from '../../src/lib/api';
import { uploadViaMedia } from '../../src/lib/photo-upload';
import {
  COMPLAINT_CATEGORIES,
  findComplaintCategory,
  type ComplaintCategory,
} from '../../src/utils/complaint';

type Photo = { uri: string; type?: string; name?: string };

const back = () => (router.canGoBack() ? router.back() : router.replace('/complaints'));

/**
 * Complaints → Raise a complaint. One column: what it is about (preselected
 * when you came from a category on the hub, and still changeable), what
 * happened, a photo if you have one, and whether your name goes with it.
 * Success opens the complaint's tracker.
 */
export default function NewComplaintScreen() {
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState<ComplaintCategory | undefined>(() =>
    findComplaintCategory(params.category),
  );
  const draft = useDraft('complaint');
  const description = draft.text;
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);

  const pickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      toast.show({
        tone: 'warning',
        message: 'To add a photo, allow photo access for Marzi in your phone’s Settings.',
      });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) {
      setPhoto({ uri: asset.uri, type: asset.mimeType, name: asset.fileName ?? undefined });
    }
  };

  const send = useMutation<{ id?: string } | undefined, Error, ComplaintCategory>({
    mutationFn: async (chosen) => {
      let photoUrl: string | undefined;
      if (photo) {
        const uploaded = await uploadViaMedia(photo.uri, {
          contentType: photo.type,
          filename: photo.name,
          visibility: 'public',
        });
        photoUrl = uploaded.publicUrl ?? uploaded.s3Key;
      }
      return api.post<{ id?: string }>('/complaints', {
        category: chosen.value,
        // The backend requires a title; the category's name is the title.
        title: chosen.label,
        // A blank description still says what the complaint is about.
        description: description.trim() || chosen.label,
        isAnonymous,
        ...(photoUrl ? { photoUrl } : {}),
      });
    },
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['my-complaints'] });
      draft.clear();
      toast.show({
        tone: 'success',
        message: 'Complaint sent. The society office will look into it.',
      });
      router.replace(created?.id ? `/complaints/${created.id}` : '/complaints');
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not sent. ${err.message || 'Please try again.'}` }),
  });

  const footer = (
    <View style={styles.stack}>
      {category ? null : (
        <Text variant="caption" tone="muted" style={styles.centerText}>
          Choose what the complaint is about.
        </Text>
      )}
      <Button
        size="lg"
        fullWidth
        loading={send.isPending}
        disabled={!category || send.isPending}
        onPress={() => category && !send.isPending && send.mutate(category)}
      >
        Send complaint
      </Button>
    </View>
  );

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Raise a complaint" onBack={back} />}
      footer={footer}
    >
      <Text variant="title3">What is it about?</Text>
      <CategoryPicker
        options={COMPLAINT_CATEGORIES}
        value={category?.value}
        onChange={setCategory}
      />

      <TextField
        label="What happened? (optional)"
        value={description}
        onChangeText={draft.setText}
        hint={draft.restored ? DRAFT_RESTORED_HINT : undefined}
        placeholder="When, where, and anything the office should know"
        multiline
        maxLength={2000}
      />
      {draft.restored && description ? (
        <Button tone="ghost" icon="close" onPress={draft.discard}>
          Clear and start again
        </Button>
      ) : null}

      <View style={styles.stack}>
        <Text variant="label">Photo (optional)</Text>
        {photo ? (
          <>
            <Image
              source={{ uri: photo.uri }}
              style={styles.photo}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              accessibilityLabel="The photo you chose"
            />
            <Button tone="outline" icon="close" onPress={() => setPhoto(null)}>
              Remove photo
            </Button>
          </>
        ) : (
          <Button tone="outline" icon="camera-outline" onPress={() => void pickPhoto()}>
            Add a photo
          </Button>
        )}
      </View>

      <SwitchRow
        label="Keep my name private"
        description="The office sees the complaint, but not your name or flat."
        value={isAnonymous}
        onValueChange={setIsAnonymous}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  centerText: { textAlign: 'center' },
  photo: { width: '100%', aspectRatio: 3 / 2, borderRadius: radiusRoles.card },
});
