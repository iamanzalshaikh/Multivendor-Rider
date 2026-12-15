import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PickupStop } from '@/lib/pickupStops';

type Props = {
  /** e.g. "Pickups · 2 shops" */
  title: string;
  stops: PickupStop[];
  /** Stop keys the rider has already collected (riders only, saved on this phone). */
  collected?: string[];
  /** When provided, each shop row can be ticked off. */
  onToggle?: (stopKey: string) => void;
  /** Header icon; defaults to the shop icon. */
  icon?: keyof typeof Ionicons.glyphMap;
};

/**
 * Condensed view of a multi-shop order: one card, one row per shop. Riders can tick
 * each shop off once its items are collected (no customer notification).
 */
export function MultiShopPickupCard({
  title,
  stops,
  collected = [],
  onToggle,
  icon = 'restaurant',
}: Props) {
  const theme = useTheme();
  const done = stops.filter((s) => collected.includes(s.key)).length;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name={icon} size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText type="label" themeColor="textSecondary">
            {title}
          </ThemedText>
          {onToggle ? (
            <ThemedText type="small" themeColor="textSecondary">
              {done} of {stops.length} collected
            </ThemedText>
          ) : null}
        </View>
      </View>

      {stops.map((stop) => {
        const isDone = collected.includes(stop.key);
        const content = (
          <>
            {onToggle ? (
              <Ionicons
                name={isDone ? 'checkbox' : 'square-outline'}
                size={22}
                color={isDone ? theme.partner : theme.primary}
              />
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <ThemedText
                style={[styles.name, isDone && { color: theme.textSecondary, textDecorationLine: 'line-through' }]}
                numberOfLines={2}
              >
                {stop.name}
              </ThemedText>
              {stop.address ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                  {stop.address}
                </ThemedText>
              ) : null}
            </View>
          </>
        );
        return onToggle ? (
          <Pressable key={stop.key} onPress={() => onToggle(stop.key)} style={styles.row}>
            {content}
          </Pressable>
        ) : (
          <View key={stop.key} style={styles.row}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two, marginBottom: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
    paddingTop: Spacing.two,
  },
  name: { fontFamily: Fonts.bold, fontSize: 15 },
});
