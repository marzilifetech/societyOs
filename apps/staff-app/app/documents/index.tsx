import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Image, Modal, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

import { palettes, radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  IconButton,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

interface StaffDocument {
  id: string;
  type: string;
  name?: string;
  /** Null for privately stored documents, which can't be previewed in the app. */
  fileUrl: string | null;
  isPrivate?: boolean;
  status?: 'VERIFIED' | 'PENDING' | string;
  uploadedAt?: string;
}

type DocIcon = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, DocIcon> = {
  AADHAAR: 'id-card-outline',
  PAN: 'card-outline',
  CONTRACT: 'document-text-outline',
  CERTIFICATION: 'school-outline',
  OTHER: 'attach-outline',
};

/** The viewer is dark whatever the theme: a document reads best on black. */
const VIEWER = palettes.dark;

const goUpload = () => router.push('/documents/upload');

export default function DocumentsScreen() {
  const ds = useDesignSystem();
  const [preview, setPreview] = useState<StaffDocument | null>(null);
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['staff-documents'],
    queryFn: () => getUnwrappedArray<StaffDocument>('/staff/documents'),
  });
  const docs = data ?? [];

  let body;
  if (isLoading) {
    body = (
      <View style={styles.gap}>
        <Skeleton height={76} radius={radiusRoles.card} />
        <Skeleton height={76} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message="Your documents couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else if (docs.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="folder-open-outline"
          title="No documents yet"
          body="Upload your Aadhaar, PAN or contract to keep them handy."
          action={{ label: 'Upload your first document', onPress: goUpload }}
        />
      </Card>
    );
  } else {
    body = docs.map((doc) => (
      <DocumentRow key={doc.id} doc={doc} onOpen={doc.fileUrl ? () => setPreview(doc) : null} />
    ));
  }

  return (
    <SafeAreaView
      testID="staff-documents"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title="Documents"
        right={
          <IconButton
            icon="add"
            tone="inverse"
            accessibilityLabel="Upload a document"
            onPress={goUpload}
          />
        }
      />
      <ScrollView
        contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        {body}
      </ScrollView>
      <PreviewModal doc={preview} onClose={() => setPreview(null)} />
    </SafeAreaView>
  );
}

function DocumentRow({ doc, onOpen }: { doc: StaffDocument; onOpen: (() => void) | null }) {
  const ds = useDesignSystem();
  const name = doc.name ?? doc.type;
  const verified = doc.status === 'VERIFIED';
  const state = verified ? 'Verified' : 'Pending';
  const date = doc.uploadedAt
    ? new Date(doc.uploadedAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  const detail = [date, doc.isPrivate || !doc.fileUrl ? 'Stored securely' : null]
    .filter(Boolean)
    .join(' · ');
  const row = (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: ds.tones.info.surface }]}>
        <Ionicons name={ICONS[doc.type] ?? 'attach-outline'} size={20} color={ds.tones.info.ink} />
      </View>
      <View style={styles.flex1}>
        <Text variant="bodyStrong">{name}</Text>
        {detail ? (
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        ) : null}
      </View>
      <StatusChip tone={verified ? 'success' : 'warning'}>{state}</StatusChip>
    </View>
  );
  // A privately stored document cannot be opened in the app, so it is not
  // offered as something to tap.
  return onOpen ? (
    <Card onPress={onOpen} accessibilityLabel={`${name}, ${state}. Opens a preview.`}>
      {row}
    </Card>
  ) : (
    <Card>{row}</Card>
  );
}

function PreviewModal({ doc, onClose }: { doc: StaffDocument | null; onClose: () => void }) {
  const isPdf = doc?.fileUrl?.toLowerCase().endsWith('.pdf');
  return (
    <Modal visible={!!doc} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        testID="document-preview"
        style={[styles.fill, { backgroundColor: VIEWER.scrim }]}
      >
        <View style={styles.viewerBar}>
          <Text
            variant="headline"
            numberOfLines={1}
            style={[styles.flex1, { color: VIEWER.foreground }]}
          >
            {doc?.name ?? doc?.type ?? 'Preview'}
          </Text>
          <IconButton
            icon="close"
            tone="inverse"
            accessibilityLabel="Close preview"
            onPress={onClose}
          />
        </View>
        {doc?.fileUrl && isPdf ? (
          <WebView
            source={{ uri: doc.fileUrl }}
            style={styles.fill}
            originWhitelist={['https://*']}
          />
        ) : null}
        {doc?.fileUrl && !isPdf ? (
          <View style={styles.imageWrap}>
            <Image
              source={{ uri: doc.fileUrl }}
              style={styles.image}
              resizeMode="contain"
              accessibilityLabel={doc.name ?? doc.type}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  content: { gap: 12, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  imageWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '90%' },
});
