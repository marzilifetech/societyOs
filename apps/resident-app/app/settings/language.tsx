import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';

const LANGUAGE_KEY = 'app_language';

const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
];

// Gated off on iOS (App Review: placeholder / developer screen) — see src/lib/features.ts.
export default function LanguageScreenGate() {
  if (!UNFINISHED_SCREENS_ENABLED) return <Redirect href={'/(tabs)' as any} />;
  return <LanguageScreen />;
}

function LanguageScreen() {
  const [selected, setSelected] = useState<string>('en');
  const [initial, setInitial] = useState<string>('en');

  useEffect(() => {
    AsyncStorage.getItem(LANGUAGE_KEY).then((stored) => {
      const code = stored ?? 'en';
      setSelected(code);
      setInitial(code);
    });
  }, []);

  const save = async () => {
    await AsyncStorage.setItem(LANGUAGE_KEY, selected);
    if (selected !== initial) {
      Alert.alert('Language Saved', 'Restart the app to apply the new language.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } else {
      router.back();
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-2 mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground">Language</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48, paddingTop: 8 }}
      >
        <Text className="text-muted-foreground text-sm mb-4">
          Pick your preferred language. Restart the app to apply.
        </Text>

        <View className="bg-background border border-border rounded-2xl overflow-hidden mb-6">
          {LANGUAGES.map((lang, i) => {
            const active = selected === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                onPress={() => setSelected(lang.code)}
                className={`flex-row items-center px-4 py-4 ${i < LANGUAGES.length - 1 ? 'border-b border-border' : ''}`}
                style={{ minHeight: 56 }}
                accessibilityRole="button"
                accessibilityLabel={`Select ${lang.label}`}
              >
                <View className="flex-1">
                  <Text className="text-foreground text-base font-semibold">{lang.native}</Text>
                  <Text className="text-muted-foreground text-xs">{lang.label}</Text>
                </View>
                {active && <Ionicons name="checkmark" size={20} color={palette['primary-ink']} />}
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={save}
          className="bg-primary-500 rounded-2xl py-4 items-center"
          style={{ minHeight: 56 }}
          accessibilityRole="button"
          accessibilityLabel="Save language preference"
        >
          <Text className="text-white text-base font-bold">Save</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
