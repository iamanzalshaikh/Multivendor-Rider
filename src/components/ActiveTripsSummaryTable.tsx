import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { RIDER_STATUS_LABELS } from '@/constants/deliveryStatus';
import { Layout, cardStyle } from '@/constants/layout';
import { Fonts, Spacing } from '@/constants/theme';
import { riderKeys } from '@/hooks/queries/keys';
import { useTheme } from '@/hooks/use-theme';
import { formatJmd } from '@/lib/money';
import {
  formatDeliveryAddress,
  formatPickupNames,
  formatRestaurantAddress,
} from '@/lib/orderDisplay';
import { fetchOrderById } from '@/services/riders';
import { isMultiLocationOrder, itemsAtStop, pickupStops } from '@/lib/pickupStops';
import type { RiderOrder } from '@/types/rider';

type Props = {
  orderIds: string[];
  /** Selected pickup shop. When given, the parent owns the filter (so the cards below follow it). */
  selectedStop?: string | null;
  onSelectStop?: (key: string | null) => void;
  /** Riders' tick-off state per order (saved on this phone). */
  checklist?: {
    collected: Record<string, string[]>;
    toggle: (orderId: string, stopKey: string) => void;
  };
};

const COL = {
  seq: 36,
  order: 78,
  customer: 110,
  pickup: 140,
  drop: 140,
  total: 96,
  status: 88,
  collect: 96,
} as const;

function lastSix(order: RiderOrder): string {
  const raw = String(order.orderNumber ?? order._id ?? '');
  const digits = raw.replace(/\D/g, '');
  const slice = (digits || raw).slice(-6).toUpperCase();
  return slice || '------';
}

function customerName(order: RiderOrder): string {
  const c = order.customerId;
  if (c && typeof c === 'object' && c.fullName) return c.fullName;
  return 'Customer';
}

function pickupLabel(order: RiderOrder): string {
  const names = formatPickupNames(order);
  if (names && names !== 'Restaurant') return names;
  return formatRestaurantAddress(order);
}

function dropLabel(order: RiderOrder): string {
  return formatDeliveryAddress(order);
}

export function ActiveTripsSummaryTable({
  orderIds,
  checklist,
  selectedStop,
  onSelectStop,
}: Props) {
  const theme = useTheme();
  const router = useRouter();
  // Pick a shop to see only its items and orders. The parent can own this so the trip cards follow.
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const controlled = onSelectStop !== undefined;
  const selected = controlled ? (selectedStop ?? null) : localSelected;
  const setSelected = controlled ? onSelectStop : setLocalSelected;

  const queries = useQueries({
    queries: orderIds.map((id) => ({
      queryKey: riderKeys.order(id),
      queryFn: () => fetchOrderById(id),
      staleTime: 15_000,
      enabled: Boolean(id),
    })),
  });

  const rows = useMemo(() => {
    return orderIds.map((id, index) => {
      const q = queries[index];
      return {
        id,
        index: index + 1,
        order: q?.data as RiderOrder | undefined,
        loading: Boolean(q?.isLoading && !q?.data),
      };
    });
  }, [orderIds, queries]);

  if (orderIds.length === 0) return null;

  const loadingAll = rows.every((r) => r.loading);

  // Every pickup location across the active trips, with how many orders need a visit.
  const locations = useMemo(() => {
    const map = new Map<string, { key: string; name: string; orders: number }>();
    for (const row of rows) {
      if (!row.order) continue;
      for (const stop of pickupStops(row.order)) {
        const cur = map.get(stop.key) ?? { key: stop.key, name: stop.name, orders: 0 };
        if (itemsAtStop(row.order, stop.key).length) cur.orders += 1;
        map.set(stop.key, cur);
      }
    }
    return [...map.values()].filter((l) => l.orders > 0);
  }, [rows]);

  const selectedName = selected
    ? locations.find((l) => l.key === selected)?.name
    : undefined;

  const visibleRows = selected
    ? rows.filter((r) => r.order && itemsAtStop(r.order, selected).length > 0)
    : rows;

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name="list" size={16} color={theme.primary} />
        </View>
        <View style={styles.headerText}>
          <ThemedText style={styles.title}>Order summary</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {orderIds.length} active · deliver in listed order
          </ThemedText>
        </View>
      </View>

      {locations.length > 0 && !loadingAll ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginBottom: Spacing.two }}
        >
          {locations.map((loc) => {
            const active = loc.key === selected;
            return (
              <Pressable
                key={loc.key}
                onPress={() => setSelected(active ? null : loc.key)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? theme.primary : theme.border,
                    backgroundColor: active ? theme.primary : 'transparent',
                  },
                ]}
              >
                <ThemedText style={[styles.chipText, { color: active ? '#fff' : theme.text }]}>
                  {loc.name} · {loc.orders}
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View
        style={[
          styles.tableCard,
          cardStyle,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      >
        {loadingAll ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={theme.primary} />
            <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: 8 }}>
              Loading orders…
            </ThemedText>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            bounces={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View>
              {/* Header */}
              <View style={[styles.row, styles.headRow, { borderBottomColor: theme.border }]}>
                <ThemedText style={[styles.headCell, { width: COL.seq }]}>#</ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.order }]}>Order</ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.customer }]}>Customer</ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.pickup }]} numberOfLines={2}>
                  {selectedName ? `Pick up at ${selectedName}` : 'Pickup'}
                </ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.drop }]}>Drop</ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.total }]}>Total</ThemedText>
                <ThemedText style={[styles.headCell, { width: COL.status }]}>Status</ThemedText>
                {selected ? (
                  <ThemedText style={[styles.headCell, { width: COL.collect }]}>Collected</ThemedText>
                ) : null}
              </View>

              {visibleRows.map((row, i) => {
                const order = row.order;
                const zebra = i % 2 === 1;
                if (!order) {
                  return (
                    <View
                      key={row.id}
                      style={[
                        styles.row,
                        zebra && { backgroundColor: theme.backgroundSelected },
                      ]}
                    >
                      <ThemedText style={[styles.cell, { width: COL.seq }]}>{row.index}</ThemedText>
                      <ThemedText
                        style={[styles.cellMuted, { width: COL.order + COL.customer }]}
                        numberOfLines={1}
                      >
                        Loading…
                      </ThemedText>
                    </View>
                  );
                }

                const statusLabel =
                  RIDER_STATUS_LABELS[order.orderStatus] ??
                  order.orderStatus.replace(/_/g, ' ');

                return (
                  <Pressable
                    key={row.id}
                    onPress={() => router.push(`/order/${order._id}` as never)}
                    style={({ pressed }) => [
                      styles.row,
                      zebra && { backgroundColor: theme.backgroundSelected },
                      pressed && { opacity: 0.85 },
                      { borderBottomColor: theme.border },
                      i < visibleRows.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <View style={[styles.seqWrap, { width: COL.seq }]}>
                      <View style={[styles.seqBadge, { backgroundColor: theme.primarySoft }]}>
                        <ThemedText style={[styles.seqText, { color: theme.primary }]}>
                          {row.index}
                        </ThemedText>
                      </View>
                    </View>
                    <ThemedText
                      style={[styles.cellBold, { width: COL.order, color: theme.primary }]}
                      numberOfLines={1}
                    >
                      …{lastSix(order)}
                    </ThemedText>
                    <ThemedText style={[styles.cell, { width: COL.customer }]} numberOfLines={1}>
                      {customerName(order)}
                    </ThemedText>
                    <ThemedText style={[styles.cell, { width: COL.pickup }]} numberOfLines={3}>
                      {selected
                        ? itemsAtStop(order, selected)
                            .map((it) => `${it.quantity}× ${it.itemName}`)
                            .join(', ')
                        : pickupLabel(order)}
                    </ThemedText>
                    <ThemedText style={[styles.cell, { width: COL.drop }]} numberOfLines={2}>
                      {dropLabel(order)}
                    </ThemedText>
                    <ThemedText style={[styles.cellBold, { width: COL.total }]} numberOfLines={1}>
                      {formatJmd(order.grandTotal)}
                    </ThemedText>
                    <ThemedText
                      style={[styles.cellMuted, { width: COL.status }]}
                      numberOfLines={2}
                    >
                      {statusLabel}
                    </ThemedText>
                    {selected ? (
                      <View style={{ width: COL.collect }}>
                        {checklist && isMultiLocationOrder(order) ? (
                          <Pressable
                            onPress={() => checklist.toggle(order._id, selected)}
                            hitSlop={8}
                            style={styles.tickWrap}
                          >
                            <Ionicons
                              name={(checklist.collected[order._id] ?? []).includes(selected) ? 'checkbox' : 'square-outline'}
                              size={20}
                              color={(checklist.collected[order._id] ?? []).includes(selected) ? theme.partner : theme.primary}
                            />
                            <ThemedText type="small" style={{ color: theme.textSecondary }}>
                              {(checklist.collected[order._id] ?? []).includes(selected) ? 'Done' : 'Tick'}
                            </ThemedText>
                          </Pressable>
                        ) : (
                          <ThemedText type="small" themeColor="textSecondary">—</ThemedText>
                        )}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { gap: Spacing.two, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontFamily: Fonts.bold, fontSize: 12 },
  tickWrap: { alignItems: 'flex-start', gap: 2 },
  wrap: {
    paddingHorizontal: Layout.screenPadding,
    marginBottom: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: {
    fontSize: 15,
    fontFamily: Fonts.extraBold,
  },
  tableCard: {
    overflow: 'hidden',
    borderRadius: Layout.cardRadius,
  },
  loadingBox: {
    paddingVertical: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  headRow: {
    minHeight: 36,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headCell: {
    fontSize: 10,
    fontFamily: Fonts.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingRight: 8,
    opacity: 0.7,
  },
  cell: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    paddingRight: 8,
  },
  cellBold: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    paddingRight: 8,
  },
  cellMuted: {
    fontSize: 11,
    fontFamily: Fonts.medium,
    paddingRight: 8,
    opacity: 0.75,
  },
  seqWrap: {
    paddingRight: 6,
    alignItems: 'flex-start',
  },
  seqBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  seqText: {
    fontSize: 11,
    fontFamily: Fonts.bold,
  },
});
