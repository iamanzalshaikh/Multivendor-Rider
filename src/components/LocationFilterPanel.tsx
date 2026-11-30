import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isMultiLocationOrder, itemsAtStop, pickupStops } from '@/lib/pickupStops';
import type { RiderOrder } from '@/types/rider';

type Props = {
  orders: RiderOrder[];
  collected: Record<string, string[]>;
  onToggle: (orderId: string, stopKey: string) => void;
};

/**
 * Filter all active trips by pickup location: pick KFC and see every item to collect
 * there, grouped by order number.
 */
export function LocationFilterPanel({ orders, collected, onToggle }: Props) {
  const theme = useTheme();
  const [selected, setSelected] = useState<string | null>(null);

  // Every location across the active trips, with how many orders need a visit there.
  const locations = useMemo(() => {
    const map = new Map<string, { key: string; name: string; orders: number }>();
    for (const order of orders) {
      for (const stop of pickupStops(order)) {
        const cur = map.get(stop.key) ?? { key: stop.key, name: stop.name, orders: 0 };
        if (itemsAtStop(order, stop.key).length) cur.orders += 1;
        map.set(stop.key, cur);
      }
    }
    return [...map.values()].filter((l) => l.orders > 0);
  }, [orders]);

  if (!orders.length || !locations.length) return null;

  const selectedName = locations.find((l) => l.key === selected)?.name;
  const matches = selected
    ? orders.filter((o) => itemsAtStop(o, selected).length > 0)
    : [];

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.header}>
        <Ionicons name="location-outline" size={18} color={theme.primary} />
        <ThemedText style={styles.title}>Filter by pickup location</ThemedText>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {locations.map((loc) => {
          const active = loc.key === selected;
          return (
            <Pressable
              key={loc.key}
              onPress={() => setSelected(active ? null : loc.key)}
              style={[
                styles.chip,
                { borderColor: active ? theme.primary : theme.border, backgroundColor: active ? theme.primary : 'transparent' },
              ]}
            >
              <ThemedText style={[styles.chipText, { color: active ? '#fff' : theme.text }]}>
                {loc.name} · {loc.orders}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      {!selected ? (
        <ThemedText type="small" themeColor="textSecondary">
          Choose a location to see everything to collect there, grouped by order.
        </ThemedText>
      ) : matches.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Nothing to collect at {selectedName} right now.
        </ThemedText>
      ) : (
        matches.map((order) => {
          const done = (collected[order._id] ?? []).includes(selected);
          const items = itemsAtStop(order, selected);
          return (
            <View key={order._id} style={[styles.orderBlock, { borderColor: theme.border }]}>
              <View style={styles.orderHead}>
                <ThemedText style={styles.orderTitle}>
                  #{order.orderNumber ?? order._id.slice(-6)}
                  {order.customerId?.fullName ? ` · ${order.customerId.fullName}` : ''}
                </ThemedText>
                {done ? (
                  <ThemedText type="small" style={{ color: theme.partner }}>Collected</ThemedText>
                ) : null}
              </View>
              {items.map((item, i) => (
                <ThemedText key={`${order._id}-${i}`} type="small" style={styles.itemLine}>
                  {item.quantity}× {item.itemName}
                  {item.specialInstructions ? ` — ${item.specialInstructions}` : ''}
                </ThemedText>
              ))}
              {isMultiLocationOrder(order) ? (
                <Pressable
                  onPress={() => onToggle(order._id, selected)}
                  style={[styles.tickBtn, { borderColor: done ? theme.border : theme.primary }]}
                >
                  <Ionicons
                    name={done ? 'checkbox' : 'square-outline'}
                    size={18}
                    color={done ? theme.textSecondary : theme.primary}
                  />
                  <ThemedText type="small" style={{ color: done ? theme.textSecondary : theme.primary }}>
                    {done ? 'Collected — tap to undo' : 'Tick off collected'}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two, marginBottom: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontFamily: Fonts.bold, fontSize: 15 },
  chips: { gap: Spacing.two, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: Fonts.bold, fontSize: 13 },
  orderBlock: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, gap: 4 },
  orderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderTitle: { fontFamily: Fonts.bold, fontSize: 14 },
  itemLine: { marginLeft: Spacing.one },
  tickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
  },
});
