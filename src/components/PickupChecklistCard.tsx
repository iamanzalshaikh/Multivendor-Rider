import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { itemsAtStop, pickupStops } from '@/lib/pickupStops';
import type { RiderOrder } from '@/types/rider';

type Props = {
  order: RiderOrder;
  collected: string[];
  onToggle: (stopKey: string) => void;
};

/** Tick off each location once its items are collected. Shown only for multi-location orders. */
export function PickupChecklistCard({ order, collected, onToggle }: Props) {
  const theme = useTheme();
  const stops = pickupStops(order);
  const done = stops.filter((s) => collected.includes(s.key)).length;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.header}>
        <Ionicons name="checkbox-outline" size={18} color={theme.primary} />
        <ThemedText style={styles.title}>Pickup checklist</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {done} of {stops.length} collected
        </ThemedText>
      </View>

      {stops.map((stop) => {
        const isDone = collected.includes(stop.key);
        const count = itemsAtStop(order, stop.key).length;
        return (
          <Pressable
            key={stop.key}
            onPress={() => onToggle(stop.key)}
            style={[styles.row, { borderColor: theme.border }]}
          >
            <Ionicons
              name={isDone ? 'checkbox' : 'square-outline'}
              size={22}
              color={isDone ? theme.partner : theme.primary}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <ThemedText style={[styles.name, isDone && { color: theme.textSecondary, textDecorationLine: 'line-through' }]}>
                {stop.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {count} item{count === 1 ? '' : 's'} · {isDone ? 'collected' : 'to collect'}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two, marginBottom: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1, fontFamily: Fonts.bold, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  name: { fontFamily: Fonts.bold, fontSize: 14 },
});
