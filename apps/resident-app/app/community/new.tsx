import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  Screen,
  ScreenHeader,
  SwitchRow,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { FEED_KEY } from '../../src/components/community/post';
import { api } from '../../src/lib/api';

const MAX_POST = 2000;

const back = () => (router.canGoBack() ? router.back() : router.replace('/community'));

/**
 * Writing a community post. There is no category picker: posts have no
 * category column, so the server dropped the choice and every post showed
 * as "General".
 */
export default function NewPostScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const publish = useMutation<unknown, Error, string>({
    mutationFn: (text) =>
      api.post('/community/posts', { content: text, isAnonymous, photoUrls: [] }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: FEED_KEY });
      toast.show({ tone: 'success', message: 'Posted. Your neighbours can see it now.' });
      back();
    },
  });

  const error = content.trim() ? undefined : 'Write something first.';

  const submit = () => {
    setShowErrors(true);
    if (error) return;
    publish.mutate(content.trim());
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="New post" onBack={back} />}
      footer={
        <Button
          icon="send"
          fullWidth
          loading={publish.isPending}
          disabled={publish.isPending}
          onPress={submit}
        >
          Post
        </Button>
      }
    >
      <TextField
        label="Your post"
        value={content}
        onChangeText={setContent}
        placeholder="Share news, ask a question or say hello."
        multiline
        lines={6}
        maxLength={MAX_POST}
        error={showErrors ? error : undefined}
      />

      <Card padding="none">
        <SwitchRow
          label="Post anonymously"
          description="Your name and flat are hidden from other residents."
          value={isAnonymous}
          onValueChange={setIsAnonymous}
        />
      </Card>

      {publish.isError ? (
        <Banner
          tone="danger"
          title="Not posted"
          body={`${publish.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}

      <Text variant="caption" tone="muted">
        Please keep it respectful and about your society. Your society’s admins can remove posts.
      </Text>
    </Screen>
  );
}
