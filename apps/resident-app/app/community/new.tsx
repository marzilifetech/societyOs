import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type Category = 'General' | 'Question' | 'Announcement';
type IoniconName = keyof typeof Ionicons.glyphMap;

const CATEGORIES: { label: Category; icon: IoniconName; color: string }[] = [
  { label: 'General', icon: 'chatbubbles', color: palette['primary-ink'] },
  { label: 'Question', icon: 'help-circle', color: '#F59E0B' },
  { label: 'Announcement', icon: 'megaphone', color: '#10B981' },
];

export default function NewPostScreen() {
  const qc = useQueryClient();
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [category, setCategory] = useState<Category>('General');

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/community/posts', { content, isAnonymous, category, photoUrls: [] }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['community-posts'] });
      router.back();
    },
    onError: (err: any) => Alert.alert('Error', err?.message ?? 'Failed to post'),
  });

  const isValid = content.trim().length > 0;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
          <TouchableOpacity onPress={() => router.back()} className="py-1 pr-3">
            <Text className="text-primary-500 text-base font-medium">Cancel</Text>
          </TouchableOpacity>
          <Text className="text-foreground text-base font-semibold">New Post</Text>
          <TouchableOpacity
            onPress={() => mutation.mutate()}
            disabled={!isValid || mutation.isPending}
            className={`px-4 py-2 rounded-xl ${isValid && !mutation.isPending ? 'bg-primary-500' : 'bg-muted'}`}
          >
            {mutation.isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text
                className={`font-semibold text-sm ${isValid ? 'text-white' : 'text-muted-foreground'}`}
              >
                Post
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView className="flex-1 px-4 pt-4" keyboardShouldPersistTaps="handled">
          <Text
            className="text-muted-foreground text-xs font-semibold uppercase mb-2.5"
            style={{ letterSpacing: 0.8 }}
          >
            Category
          </Text>
          <View className="flex-row mb-5" style={{ gap: 10 }}>
            {CATEGORIES.map((cat) => {
              const active = category === cat.label;
              return (
                <TouchableOpacity
                  key={cat.label}
                  onPress={() => setCategory(cat.label)}
                  className={`flex-row items-center px-3.5 py-2 rounded-full border ${active ? 'bg-primary-50 border-primary-500' : 'bg-background border-border'}`}
                  style={{ gap: 6 }}
                >
                  <Ionicons
                    name={cat.icon}
                    size={14}
                    color={active ? cat.color : palette['muted-foreground']}
                  />
                  <Text
                    className={`text-xs ${active ? 'text-primary-700 font-semibold' : 'text-foreground'}`}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            className="text-foreground"
            style={{ fontSize: 15, lineHeight: 22, minHeight: 160, textAlignVertical: 'top' }}
            placeholder="Share something with your community…"
            placeholderTextColor={palette['muted-foreground']}
            value={content}
            onChangeText={setContent}
            multiline
            autoFocus
            textAlignVertical="top"
          />

          <View className="flex-row items-center justify-between bg-background border border-border rounded-2xl px-4 py-3.5 mt-5">
            <View className="flex-1 pr-3">
              <Text className="text-foreground font-medium text-sm">Post anonymously</Text>
              <Text className="text-muted-foreground text-xs mt-0.5">
                Your name will be hidden from other residents
              </Text>
            </View>
            <Switch
              value={isAnonymous}
              onValueChange={setIsAnonymous}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.card}
            />
          </View>

          <Text className="text-muted-foreground text-xs mt-4 leading-5">
            By posting, you agree to keep the conversation respectful and relevant to your society
            community.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
