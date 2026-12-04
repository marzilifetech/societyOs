import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  View,
  TouchableOpacity,
  Linking,
  Alert,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  NATIONAL_EMERGENCY_NUMBERS,
  readEmergencyContacts,
  type EmergencyContact,
} from '../../src/utils/emergency-contacts';

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Who to call in an emergency: the society's own numbers (set by the admin),
 * then the national ones. The "Security Desk" entry used to be a made-up
 * placeholder number.
 */
export default function SecurityScreen() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['emergency-contacts'],
    queryFn: () => api.get<unknown>('/residents/society/emergency-contacts'),
    staleTime: 30 * 60_000,
  });
  const society = readEmergencyContacts(data);

  const callNumber = (number: string, label: string) => {
    const url = `tel:${number.replace(/\s/g, '')}`;
    Linking.openURL(url).catch(() =>
      Alert.alert('Cannot call', `Please call ${label} at ${number}.`),
    );
  };

  const row = (contact: EmergencyContact, icon: IoniconName) => (
    <TouchableOpacity
      key={`${contact.label}-${contact.phone}`}
      onPress={() => callNumber(contact.phone, contact.label)}
      accessibilityRole="button"
      accessibilityLabel={`Call ${contact.label}, ${contact.phone}`}
      className="bg-background rounded-2xl p-4 mb-2.5 flex-row items-center border border-border min-h-[64px]"
      activeOpacity={0.7}
    >
      <View className="w-11 h-11 rounded-2xl bg-primary-50 items-center justify-center mr-3.5">
        <Ionicons name={icon} size={22} color={palette['primary-ink']} />
      </View>
      <View className="flex-1">
        <Text className="text-foreground text-base font-semibold">{contact.label}</Text>
        <Text className="text-muted-foreground text-sm mt-0.5">{contact.phone}</Text>
      </View>
      <Text className="text-primary-500 text-sm font-semibold">Call</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-5 py-4">
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          className="mr-3 min-h-[44px] min-w-[44px] justify-center"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-foreground text-2xl font-bold">Security</Text>
          <Text className="text-muted-foreground text-sm">Emergency contacts</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <View className="bg-tone-danger rounded-2xl p-4 mb-6 border border-tone-danger-border">
          <View className="flex-row items-center mb-1">
            <Ionicons name="alert-circle" size={18} color={tones.danger.ink} />
            <Text className="text-tone-danger-ink text-sm font-semibold ml-1.5">
              In an emergency
            </Text>
          </View>
          <Text className="text-foreground text-sm leading-5">
            Call your society's security first. For police, fire or an ambulance, call 112.
          </Text>
        </View>

        <Text className="text-muted-foreground text-xs font-semibold mb-3 tracking-wider">
          YOUR SOCIETY
        </Text>
        {isLoading ? (
          <ActivityIndicator color={palette['primary-ink']} style={{ marginVertical: 16 }} />
        ) : isError ? (
          <TouchableOpacity onPress={() => refetch()} accessibilityRole="button" className="mb-4">
            <Text className="text-muted-foreground text-sm">
              Couldn't load your society's numbers. Tap to retry.
            </Text>
          </TouchableOpacity>
        ) : society.length === 0 ? (
          <Text className="text-muted-foreground text-sm mb-4">
            Your society hasn't added its security numbers yet. Ask the office to add them.
          </Text>
        ) : (
          society.map((c) =>
            row(c, /security|guard|gate/i.test(c.label) ? 'shield-checkmark' : 'call'),
          )
        )}

        <Text className="text-muted-foreground text-xs font-semibold mt-4 mb-3 tracking-wider">
          NATIONAL NUMBERS
        </Text>
        {NATIONAL_EMERGENCY_NUMBERS.map((c, i) =>
          row(c, (['alert-circle', 'car-sport', 'flame', 'medkit'] as IoniconName[])[i]),
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
