import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, TextInput, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { DateField } from '../../src/components/common/DateField';
import { api } from '../../src/lib/api';

type Vendor = {
  id: string;
  name: string;
  category: string;
  phone: string;
};

type OrderItem = {
  name: string;
  quantity: string;
  price: string;
};

type Order = {
  id: string;
  status: string;
  /** Prisma Decimal — arrives as a string. */
  totalAmount: string | number;
  createdAt: string;
  vendor?: { id: string };
};

const ORDER_STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  PENDING: { bgClass: 'bg-tone-progress', textClass: 'text-tone-progress-ink', label: 'Pending' },
  CONFIRMED: { bgClass: 'bg-primary-100', textClass: 'text-primary-700', label: 'Confirmed' },
  OUT_FOR_DELIVERY: {
    bgClass: 'bg-primary-100',
    textClass: 'text-primary-700',
    label: 'Out for delivery',
  },
  DELIVERED: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Delivered' },
  CANCELLED: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Cancelled' },
};

function fmt(n: number) {
  return `₹${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
}

export default function VendorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [items, setItems] = useState<OrderItem[]>([{ name: '', quantity: '1', price: '' }]);
  const [notes, setNotes] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const qc = useQueryClient();

  const {
    data: vendor,
    isLoading: vendorLoading,
    isError: vendorError,
  } = useQuery<Vendor>({
    queryKey: ['vendor', id],
    queryFn: () => api.get<Vendor>(`/vendors/${id}`),
    enabled: !!id,
  });

  // Filtered on the server (it pages 20 at a time, so filtering here alone
  // could miss this vendor's orders); filtered here too for older servers.
  const {
    data: orders,
    isLoading: ordersLoading,
    isError: ordersError,
    refetch: refetchOrders,
  } = useQuery<Order[]>({
    queryKey: ['vendor-orders', id],
    queryFn: async () => {
      const all = await api.get<Order[]>(
        `/vendors/orders/mine?vendorId=${encodeURIComponent(String(id))}&limit=50`,
      );
      return (Array.isArray(all) ? all : []).filter((o) => !o.vendor?.id || o.vendor.id === id);
    },
    enabled: !!id,
  });

  const mutation = useMutation({
    mutationFn: (body: object) => api.post(`/vendors/${id}/orders`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-orders', id] });
      Alert.alert('Order placed!', 'Your order has been submitted to the vendor.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetchOrders();
    setRefreshing(false);
  };

  const addItem = () => setItems((prev) => [...prev, { name: '', quantity: '1', price: '' }]);

  const updateItem = (idx: number, field: keyof OrderItem, value: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  const removeItem = (idx: number) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const total = items.reduce((sum, it) => {
    const qty = parseFloat(it.quantity) || 0;
    const price = parseFloat(it.price) || 0;
    return sum + qty * price;
  }, 0);

  const handleSubmit = () => {
    const validItems = items
      .filter((it) => it.name.trim() && it.quantity && it.price)
      .map((it) => ({
        name: it.name.trim(),
        quantity: parseInt(it.quantity, 10),
        unitPrice: parseFloat(it.price),
      }));
    if (validItems.length === 0) {
      Alert.alert('Required', 'Add at least one item with name, quantity, and price.');
      return;
    }
    if (validItems.some((it) => !(it.quantity >= 1) || !(it.unitPrice >= 0))) {
      Alert.alert(
        'Check items',
        'Quantity must be a whole number of at least 1, and price a valid amount.',
      );
      return;
    }
    mutation.mutate({
      items: validItems,
      notes: notes.trim() || undefined,
      // Local calendar date picked by the resident (YYYY-MM-DD).
      deliveryAt: deliveryDate || undefined,
    });
  };

  if (vendorError) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center p-8">
        <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
          <Ionicons name="alert-circle" size={32} color={palette['primary-ink']} />
        </View>
        <Text className="text-muted-foreground text-base mb-4">Could not load vendor</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          className="bg-primary-500 rounded-2xl px-6 py-3"
        >
          <Text className="text-white font-semibold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 items-center justify-center mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-foreground text-xl font-bold flex-1" numberOfLines={1}>
          {vendorLoading ? 'Loading…' : (vendor?.name ?? 'Vendor')}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={palette['primary-ink']}
          />
        }
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 80 }}
      >
        {/* Vendor info card */}
        {vendor && (
          <View className="bg-background border border-border rounded-3xl p-4 mb-6">
            <View className="flex-row items-center mb-2">
              <View className="w-11 h-11 rounded-xl bg-primary-50 items-center justify-center mr-3">
                <Ionicons name="storefront" size={20} color={palette['primary-ink']} />
              </View>
              <Text className="text-foreground text-xl font-extrabold">{vendor.name}</Text>
            </View>
            <View className="flex-row items-center mb-1 gap-1.5">
              <Ionicons name="business" size={14} color={palette['muted-foreground']} />
              <Text className="text-muted-foreground text-sm">{vendor.category}</Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="call" size={14} color={palette['muted-foreground']} />
              <Text className="text-muted-foreground text-sm">{vendor.phone}</Text>
            </View>
          </View>
        )}

        {/* Place Order */}
        <Text className="text-muted-foreground text-xs font-bold mb-3 tracking-wide">
          PLACE ORDER
        </Text>

        {items.map((item, idx) => (
          <View key={idx} className="bg-background border border-border rounded-2xl p-3.5 mb-2.5">
            <View className="flex-row justify-between items-center mb-2">
              <Text className="text-muted-foreground text-xs font-bold">ITEM {idx + 1}</Text>
              {items.length > 1 && (
                <TouchableOpacity onPress={() => removeItem(idx)} className="px-2 py-1">
                  <Text className="text-tone-danger-ink text-[13px]">Remove</Text>
                </TouchableOpacity>
              )}
            </View>
            <TextInput
              value={item.name}
              onChangeText={(v) => updateItem(idx, 'name', v)}
              placeholder="Item name"
              placeholderTextColor={palette['muted-foreground']}
              className="bg-muted rounded-xl border border-border text-foreground text-[15px] p-3 min-h-[48px] mb-2"
            />
            <View className="flex-row gap-2">
              <TextInput
                value={item.quantity}
                onChangeText={(v) => updateItem(idx, 'quantity', v)}
                placeholder="Qty"
                placeholderTextColor={palette['muted-foreground']}
                keyboardType="numeric"
                className="bg-muted rounded-xl border border-border text-foreground text-[15px] p-3 min-h-[48px] flex-1"
              />
              <TextInput
                value={item.price}
                onChangeText={(v) => updateItem(idx, 'price', v)}
                placeholder="Price (₹)"
                placeholderTextColor={palette['muted-foreground']}
                keyboardType="numeric"
                className="bg-muted rounded-xl border border-border text-foreground text-[15px] p-3 min-h-[48px] flex-[2]"
              />
            </View>
          </View>
        ))}

        <TouchableOpacity
          onPress={addItem}
          className="rounded-2xl border border-primary-200 py-3 items-center mb-4 min-h-[48px] justify-center flex-row gap-1.5"
        >
          <Ionicons name="add" size={18} color={palette['primary-ink']} />
          <Text className="text-primary-500 font-bold">Add Item</Text>
        </TouchableOpacity>

        <Text className="text-muted-foreground text-xs font-bold mb-2 tracking-wide">NOTES</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Special instructions…"
          placeholderTextColor={palette['muted-foreground']}
          multiline
          numberOfLines={3}
          style={{ textAlignVertical: 'top' }}
          className="bg-muted rounded-xl border border-border text-foreground text-[15px] p-3 min-h-[90px] mb-4"
        />

        <View className="mb-4">
          <DateField
            label="Delivery Date"
            value={deliveryDate}
            onChange={setDeliveryDate}
            mode="date"
            minimumDate={new Date()}
          />
        </View>

        {/* Running total */}
        <View className="bg-primary-50 border border-primary-100 rounded-2xl p-4 flex-row justify-between items-center mb-5">
          <Text className="text-muted-foreground text-[15px] font-semibold">Order Total</Text>
          <Text className="text-primary-500 text-2xl font-extrabold">{fmt(total)}</Text>
        </View>

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={mutation.isPending}
          className="bg-primary-500 rounded-2xl py-4 items-center min-h-[56px] mb-8"
        >
          <Text className="text-white text-[17px] font-bold">
            {mutation.isPending ? 'Placing Order…' : 'Place Order'}
          </Text>
        </TouchableOpacity>

        {/* My Orders */}
        <Text className="text-muted-foreground text-xs font-bold mb-3 tracking-wide">
          MY ORDERS
        </Text>

        {ordersLoading &&
          [1, 2].map((i) => <View key={i} className="bg-background rounded-2xl h-[70px] mb-2.5" />)}

        {ordersError && (
          <View className="bg-background border border-border rounded-2xl p-4 items-center mb-4">
            <Text className="text-muted-foreground text-sm mb-2">Could not load orders</Text>
            <TouchableOpacity onPress={() => refetchOrders()}>
              <Text className="text-primary-500 text-[13px] font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!ordersLoading && !ordersError && orders?.length === 0 && (
          <View className="bg-background border border-border rounded-2xl p-5 items-center mb-4">
            <Text className="text-muted-foreground text-sm">No orders yet</Text>
          </View>
        )}

        {orders?.map((order: Order) => {
          const meta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.PENDING;
          return (
            <View
              key={order.id}
              className="bg-background border border-border rounded-2xl p-3.5 mb-2.5 flex-row justify-between items-center"
            >
              <View>
                <Text className="text-foreground text-sm font-semibold">
                  {new Date(order.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
                <Text className="text-muted-foreground text-[13px] mt-0.5">
                  {fmt(Number(order.totalAmount))}
                </Text>
              </View>
              <View className={`rounded-full px-2.5 py-1 ${meta.bgClass}`}>
                <Text className={`text-xs font-bold ${meta.textClass}`}>{meta.label}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
