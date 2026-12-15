import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useState } from 'react';
import { Linking, Modal, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  ChipGroup,
  EmptyState,
  IconButton,
  ListRow,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { RowIcon } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { unwrapList } from '../../src/lib/unwrapped-get';

/**
 * A row of GET /staff/community/training. `fileUrl` is the storage key;
 * `signedUrl` is the link that opens it, signed by the server.
 */
type Material = {
  id: string;
  title: string;
  description?: string | null;
  fileUrl?: string | null;
  signedUrl?: string | null;
  fileType?: string | null;
  category?: string | null;
};

const CATEGORIES = ['All', 'Onboarding', 'Safety', 'Trade', 'Soft Skills'] as const;
type Category = (typeof CATEGORIES)[number];

type Kind = 'document' | 'video';

function kindOf(m: Material): Kind {
  const name = `${m.fileType ?? ''} ${m.fileUrl ?? ''}`;
  return /\bMP4\b|\.(mp4|mov|m4v|webm)\b/i.test(name) ? 'video' : 'document';
}

const KIND_WORD: Record<Kind, string> = { document: 'Document', video: 'Video' };

/**
 * Staff → Training (BRD 4.6): the guides and videos the office uploaded.
 * The server filters by topic; search narrows by title on the phone. A
 * document opens on the phone from its signed link (no third-party viewer:
 * it used to go through Google's, handing over the society's link); a video
 * plays here.
 */
export default function TrainingScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const [category, setCategory] = useState<Category>('All');
  const [search, setSearch] = useState('');
  const [playing, setPlaying] = useState<Material | null>(null);

  const {
    data: materials = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['training', category],
    queryFn: () =>
      unwrapList<Material>(
        `/staff/community/training${category === 'All' ? '' : `?category=${encodeURIComponent(category)}`}`,
      ),
  });

  const needle = search.trim().toLowerCase();
  const shown = needle
    ? materials.filter((m) => m.title.toLowerCase().includes(needle))
    : materials;

  const open = async (m: Material) => {
    if (!m.signedUrl) {
      toast.show({
        message: 'This guide cannot be opened. Ask the office to upload it again.',
        tone: 'danger',
      });
      return;
    }
    if (kindOf(m) === 'video') {
      setPlaying(m);
      return;
    }
    try {
      await Linking.openURL(m.signedUrl);
    } catch (err: unknown) {
      console.warn('[training] could not open', err instanceof Error ? err.message : err);
      toast.show({
        message: 'Could not open the guide. Install a PDF viewer, or try again.',
        tone: 'danger',
      });
    }
  };

  let body;
  if (isLoading) {
    body = (
      <View testID="training-loading" style={styles.gap}>
        <Skeleton height={72} radius={radiusRoles.card} />
        <Skeleton height={72} radius={radiusRoles.card} />
        <Skeleton height={72} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load training." onRetry={() => void refetch()} />;
  } else if (materials.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="school-outline"
          title={category === 'All' ? 'No training yet' : `No ${category} training yet`}
          body="Guides and videos the office uploads appear here."
        />
      </Card>
    );
  } else if (shown.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="search-outline"
          title={`Nothing matches “${search.trim()}”`}
          body="Try another word, or clear the search."
        />
      </Card>
    );
  } else {
    body = (
      <Card padding="none">
        {shown.map((m) => {
          const kind = kindOf(m);
          return (
            <ListRow
              key={m.id}
              leading={
                <RowIcon
                  icon={kind === 'video' ? 'play-circle-outline' : 'document-text-outline'}
                />
              }
              title={m.title}
              subtitle={[KIND_WORD[kind], m.category].filter(Boolean).join(' · ')}
              meta={m.description ?? undefined}
              trailing="chevron"
              onPress={() => void open(m)}
            />
          );
        })}
      </Card>
    );
  }

  return (
    <SafeAreaView
      testID="staff-training"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Training" subtitle="Guides and videos from the office" />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => void refetch()} />
        }
      >
        <TextField
          label="Search training"
          value={search}
          onChangeText={setSearch}
          placeholder="A word from the title"
        />
        <ChipGroup
          accessibilityLabel="Topic"
          options={CATEGORIES.map((c) => ({ value: c, label: c }))}
          value={[category]}
          onChange={(v) => setCategory(v[0] ?? 'All')}
        />
        {body}
      </ScrollView>

      <Modal
        visible={playing !== null}
        animationType="slide"
        onRequestClose={() => setPlaying(null)}
      >
        {playing?.signedUrl ? (
          <SafeAreaView style={[styles.fill, { backgroundColor: ds.colors.background }]}>
            <View style={[styles.playerBar, { padding: ds.sizes.screenPadding }]}>
              <Text variant="title3" numberOfLines={2} style={styles.fill}>
                {playing.title}
              </Text>
              <IconButton
                icon="close"
                accessibilityLabel="Close video"
                onPress={() => setPlaying(null)}
              />
            </View>
            <TrainingVideo url={playing.signedUrl} />
          </SafeAreaView>
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}

function TrainingVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView style={styles.fill} player={player} allowsFullscreen allowsPictureInPicture />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  playerBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
