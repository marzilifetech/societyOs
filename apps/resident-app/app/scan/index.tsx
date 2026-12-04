import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { Camera, CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, useEffect } from 'react';
import { View, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { StatusPill, type RdStatusTone } from '../../src/components/ui';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';

type VisitorPass = {
  id: string;
  name: string;
  purpose?: string;
  status: string;
  validUntil?: string;
  flat?: { number: string; block?: string };
};

export default function ScanScreen() {
  const t = useTheme();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [result, setResult] = useState<VisitorPass | null>(null);

  useEffect(() => {
    Camera.requestCameraPermissionsAsync().then(({ status }) =>
      setHasPermission(status === 'granted'),
    );
  }, []);

  const lookup = useMutation({
    mutationFn: (token: string) => api.get<VisitorPass>(`/visitors/qr/${token}`),
    onSuccess: (data: VisitorPass) => {
      setResult(data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    },
    onError: (err: any) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      Alert.alert('Not found', err?.message ?? 'Could not look up this QR code.', [
        { text: 'Try Again', onPress: () => setScanned(false) },
      ]);
    },
  });

  const handleBarcode = ({ data }: { data: string }) => {
    if (scanned || lookup.isPending) return;
    setScanned(true);
    lookup.mutate(data);
  };

  if (hasPermission === null) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator color={t.accentPrimary} />
      </SafeAreaView>
    );
  }

  if (!hasPermission) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-8">
        <View className="w-20 h-20 rounded-full bg-primary-50 items-center justify-center mb-5">
          <Ionicons name="camera-outline" size={40} color={t.accentPrimary} />
        </View>
        <Text className="text-foreground text-lg font-semibold mb-2 text-center">
          Camera access required
        </Text>
        <Text
          className="text-muted-foreground text-base text-center mb-6"
          style={{ lineHeight: t.fontBase * t.lineHeight }}
        >
          Camera access is needed to scan QR codes.
        </Text>
        <TouchableOpacity
          className="bg-primary-500 rounded-full px-6 flex-row items-center gap-2"
          style={{ minHeight: t.touchTarget, justifyContent: 'center' }}
          onPress={() =>
            Camera.requestCameraPermissionsAsync().then(({ status }) =>
              setHasPermission(status === 'granted'),
            )
          }
        >
          <Ionicons name="camera-outline" size={18} color="#fff" />
          <Text className="text-white font-semibold text-base">Allow Camera</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="mt-4 flex-row items-center gap-1"
          style={{ minHeight: t.touchTargetSm, justifyContent: 'center' }}
          onPress={() => router.back()}
        >
          <Ionicons name="chevron-back" size={16} color={palette['muted-foreground']} />
          <Text className="text-muted-foreground text-sm">Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (result) {
    // Status chips follow the StatusPill soft-tone vocabulary.
    const statusTone: Record<string, RdStatusTone> = {
      EXPECTED: 'pending',
      CHECKED_IN: 'resolved',
      CHECKED_OUT: 'neutral',
      DENIED: 'cancelled',
    };
    const tone = statusTone[result.status] ?? 'neutral';
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 px-6 pt-4">
          <TouchableOpacity
            onPress={() => router.back()}
            className="self-start flex-row items-center gap-1 -ml-2 p-2 mb-4"
          >
            <Ionicons name="chevron-back" size={22} color={palette.foreground} />
            <Text className="text-foreground text-base">Back</Text>
          </TouchableOpacity>

          <View className="flex-row items-center gap-3 mb-1">
            <View className="w-12 h-12 rounded-full bg-primary-50 items-center justify-center">
              <Ionicons name="checkmark-circle" size={26} color={t.accentPrimary} />
            </View>
            <View>
              <Text className="text-foreground text-2xl font-bold">Visitor Pass</Text>
              <Text className="text-muted-foreground text-sm">Scanned successfully</Text>
            </View>
          </View>

          <View className="bg-background border border-border rounded-2xl p-5 gap-3.5 mt-5">
            <Row label="Name" value={result.name} />
            {result.purpose ? <Row label="Purpose" value={result.purpose} /> : null}
            {result.flat ? (
              <Row
                label="Flat"
                value={[result.flat.block, result.flat.number].filter(Boolean).join('-')}
              />
            ) : null}
            {result.validUntil ? (
              <Row
                label="Valid Until"
                value={new Date(result.validUntil).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              />
            ) : null}
            <View className="flex-row justify-between items-center pt-3 border-t border-border">
              <Text className="text-muted-foreground text-sm">Status</Text>
              <StatusPill label={result.status.replace('_', ' ')} tone={tone} />
            </View>
          </View>

          <TouchableOpacity
            className="mt-7 bg-primary-500 rounded-full items-center flex-row justify-center gap-2"
            style={{ minHeight: t.touchTarget, justifyContent: 'center' }}
            onPress={() => {
              setScanned(false);
              setResult(null);
            }}
          >
            <Ionicons name="scan" size={18} color="#fff" />
            <Text className="text-white font-semibold text-base">Scan Another</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        onBarcodeScanned={handleBarcode}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      >
        <SafeAreaView style={{ flex: 1 }}>
          {/* Header */}
          <View className="flex-row items-center px-6 pt-2 pb-4">
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                minHeight: t.touchTarget,
                minWidth: t.touchTarget,
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </TouchableOpacity>
            <View
              className="flex-1 flex-row items-center justify-center gap-2"
              style={{ marginRight: t.touchTarget }}
            >
              <Ionicons name="qr-code" size={18} color="#fff" />
              <Text className="text-white font-semibold text-base">Scan QR Code</Text>
            </View>
          </View>

          {/* Viewfinder */}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 240, height: 240, position: 'relative' }}>
              {/* Corner brackets */}
              {[
                { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
                { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
                { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
                { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
              ].map((s, i) => (
                <View
                  key={i}
                  style={[
                    {
                      position: 'absolute',
                      width: 44,
                      height: 44,
                      borderColor: '#fff',
                      borderRadius: 4,
                    },
                    s as any,
                  ]}
                />
              ))}

              {lookup.isPending && (
                <View
                  style={{
                    position: 'absolute',
                    inset: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    borderRadius: 8,
                  }}
                >
                  <ActivityIndicator color="white" />
                  <Text style={{ color: '#fff', fontSize: 13, marginTop: 8 }}>Verifying…</Text>
                </View>
              )}
            </View>
          </View>

          <View style={{ paddingBottom: 48, alignItems: 'center' }}>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: t.fontSm }}>
              Hold steady over a visitor gate pass
            </Text>
          </View>
        </SafeAreaView>
      </CameraView>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between items-center">
      <Text className="text-muted-foreground text-sm">{label}</Text>
      <Text className="text-foreground text-sm font-semibold flex-1 text-right">{value}</Text>
    </View>
  );
}
