import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  View,
  StyleSheet,
  RefreshControl,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { dialog } from '@/lib/dialog';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';

import { toast } from '@/lib/toast';
import { itemsAtStop } from '@/lib/pickupStops';

import { ActiveOrderCard } from '@/components/ActiveOrderCard';
import { ActiveTripsSummaryTable } from '@/components/ActiveTripsSummaryTable';
import { BatchUpdateModal } from '@/components/BatchUpdateModal';
import { ScreenHeader } from '@/components/screen-header';
import { RiderTripSkeleton } from '@/components/skeleton';
import { SwipeToConfirm } from '@/components/SwipeToConfirm';
import { TabScrollView } from '@/components/tab-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Layout } from '@/constants/layout';
import { Fonts, Spacing } from '@/constants/theme';
import { useRiderOrderCache } from '@/hooks/queries/rider';
import { invalidateAfterDeliveryComplete, invalidateAfterOrderAction } from '@/lib/riderQueryInvalidation';
import {
  optimisticStatusForAction,
  patchOrderStatusOptimistic,
} from '@/lib/optimisticOrderStatus';
import { useClearStaleActiveTrip } from '@/hooks/use-clear-stale-active-trip';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useRiderProfile } from '@/hooks/use-rider-profile';
import { useTheme } from '@/hooks/use-theme';
import { riderKeys } from '@/hooks/queries/keys';
import {
  completeDelivery,
  markArrived,
  markItemsPurchased,
  rejectOrder,
  startOnTheWay,
  batchUpdateCaseOrderStatuses,
  fetchOrderById,
} from '@/services/riders';
import { DEFAULT_ETA_MINUTES } from '@/constants/deliveryStatus';
import { useEtaPicker } from '@/hooks/use-eta-picker';
import {
  batchMismatchReason,
  statusBreakdown,
  type BatchTargetStatus,
} from '@/lib/batchUpdate';
import type { RiderOrder } from '@/types/rider';
import { useCollectedStops } from '@/hooks/use-collected-stops';

function ActiveTripItem({ orderId, stopKey }: { orderId: string; stopKey?: string | null }) {
  const qc = useQueryClient();
  const activeOrderQ = useRiderOrderCache(orderId);
  useClearStaleActiveTrip(orderId, activeOrderQ.data?.orderStatus);

  const actionMut = useMutation({
    mutationFn: async ({
      id,
      action,
      etaMinutes,
    }: {
      id: string;
      action: 'reject' | 'processing' | 'on_the_way' | 'arrived' | 'complete' | 'pickup' | 'start';
      etaMinutes?: number;
    }) => {
      if (action === 'reject') return rejectOrder(id);
      if (action === 'processing' || action === 'pickup') return markItemsPurchased(id);
      if (action === 'on_the_way' || action === 'start') {
        return startOnTheWay(id, etaMinutes ?? DEFAULT_ETA_MINUTES);
      }
      if (action === 'arrived') return markArrived(id);
      if (action === 'complete') {
        const method = String(activeOrderQ.data?.paymentMethod ?? '').toUpperCase();
        if (method === 'COD') {
          throw new Error('Open Collect & deliver to record cash and get customer confirmation');
        }
      }
      return completeDelivery(id);
    },
    onMutate: async ({ id, action }) => {
      const nextStatus = optimisticStatusForAction(action);
      if (!nextStatus) return;
      await qc.cancelQueries({ queryKey: riderKeys.order(id) });
      const prev = patchOrderStatusOptimistic(qc, id, nextStatus);
      return { prev, id };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev && ctx.id) {
        qc.setQueryData(riderKeys.order(ctx.id), ctx.prev);
      }
      dialog.alert('Action failed', e instanceof Error ? e.message : 'Try again');
    },
    onSuccess: (data, { id, action }) => {
      if (data && typeof data === 'object' && '_id' in (data as object)) {
        const updated = data as RiderOrder;
        qc.setQueryData(riderKeys.order(id), (prev: RiderOrder | undefined) =>
          prev ? { ...prev, ...updated } : updated,
        );
      }
      if (action === 'complete') {
        invalidateAfterDeliveryComplete(qc, id);
      } else {
        invalidateAfterOrderAction(qc, id);
      }
    },
  });

  if (activeOrderQ.isLoading && !activeOrderQ.data) {
    return <RiderTripSkeleton />;
  }
  if (!activeOrderQ.data) return null;

  return (
    <View style={styles.section}>
      <ActiveOrderCard
        order={activeOrderQ.data}
        onlyStopKey={stopKey}
        busy={actionMut.isPending}
        onAction={(action, opts) => {
          actionMut.mutate({
            id: orderId,
            action,
            etaMinutes: opts?.etaMinutes,
          });
        }}
      />
    </View>
  );
}

export default function TripScreen() {
  const theme = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const tabBarHeight = useTabBarHeight();
  const [refreshing, setRefreshing] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [swipeKey, setSwipeKey] = useState(0);
  const { pickEta, etaPickerModal } = useEtaPicker();

  const {
    rider,
    onlineStatus,
    activeOrderIds,
    refetch: refetchProfile,
    isLoading: profileLoading,
  } = useRiderProfile();

  const activeOrderQueries = useQueries({
    queries: activeOrderIds.map((id) => ({
      queryKey: riderKeys.order(id),
      queryFn: () => fetchOrderById(id),
      staleTime: 10_000,
      enabled: Boolean(id),
    })),
  });

  const tripIds = activeOrderIds;

  const activeOrders = useMemo(() => {
    return activeOrderQueries
      .map((q) => q.data)
      .filter((o): o is RiderOrder => Boolean(o));
  }, [activeOrderQueries]);

  // Shop picked in the filter: only that shop's trips are shown on this screen.
  const [stopFilter, setStopFilter] = useState<string | null>(null);
  const activeStop =
    stopFilter && activeOrders.some((o) => itemsAtStop(o, stopFilter).length > 0)
      ? stopFilter
      : null;
  const visibleTripIds = activeStop
    ? tripIds.filter((id) => {
        const o = activeOrders.find((x) => x._id === id);
        return o ? itemsAtStop(o, activeStop).length > 0 : false;
      })
    : tripIds;

  const checklist = useCollectedStops(activeOrderIds);
  const mismatchReason = useMemo(() => batchMismatchReason(activeOrders), [activeOrders]);

  const batchUpdateMut = useMutation({
    mutationFn: async (input: {
      status: BatchTargetStatus;
      orderIds: string[];
      etaMinutes?: number;
    }) => batchUpdateCaseOrderStatuses(input),
    onSuccess: (result, vars) => {
      const updated = result.updatedCount ?? result.updated?.length ?? vars.orderIds.length;
      const failed = result.failed?.length ?? 0;
      if (failed > 0) {
        toast.success(`Updated ${updated}. ${failed} could not move with this batch.`);
      } else {
        toast.success(`Updated ${updated} deliveries.`);
      }
      setShowBatchModal(false);
      setSwipeKey((k) => k + 1);
      activeOrderIds.forEach((id) => {
        void qc.invalidateQueries({ queryKey: riderKeys.order(id) });
      });
      void refetchProfile();
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : 'Try again', 'Batch update failed');
      setSwipeKey((k) => k + 1);
    },
  });

  if (profileLoading && !rider) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <ScreenHeader title="Active trips" subtitle="Loading?" />
        <RiderTripSkeleton />
      </View>
    );
  }

  if (!onlineStatus) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background, paddingBottom: tabBarHeight }]}>
        <View style={[styles.emptyIcon, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="cloud-offline-outline" size={44} color={theme.textSecondary} />
        </View>
        <ThemedText style={styles.emptyTitle}>Go online to see your trips</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
          Turn on availability from Home, then accept a job from the Jobs tab.
        </ThemedText>
        <Pressable
          onPress={() => router.push('/(tabs)')}
          style={[styles.cta, { backgroundColor: theme.primary }]}>
          <ThemedText style={styles.ctaText}>Open Home</ThemedText>
        </Pressable>
      </View>
    );
  }

  if (activeOrderIds.length === 0) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <ScreenHeader title="Active trips" subtitle="No delivery in progress" />
        <View style={[styles.emptyBody, { paddingBottom: tabBarHeight }]}>
          <View style={[styles.emptyIcon, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="navigate-outline" size={44} color={theme.textSecondary} />
          </View>
          <ThemedText style={styles.emptyTitle}>No active trip</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
            Accept a job from the Jobs tab to start a delivery.
          </ThemedText>
          <Pressable
            onPress={() => router.push('/(tabs)/jobs')}
            style={[styles.cta, { backgroundColor: theme.primary }]}>
            <ThemedText style={styles.ctaText}>Browse delivery jobs</ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Active trips" subtitle="Complete each step to finish delivery" />
      <TabScrollView
        style={styles.flex1}
        contentContainerStyle={{ paddingBottom: tabBarHeight + Spacing.four }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await Promise.all([
                  ...activeOrderIds.map((id) => qc.refetchQueries({ queryKey: riderKeys.order(id) })),
                  refetchProfile(),
                ]);
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }>
        <ActiveTripsSummaryTable
          orderIds={tripIds}
          checklist={checklist}
          selectedStop={activeStop}
          onSelectStop={setStopFilter}
        />


        {visibleTripIds.map((id) => (
          <ActiveTripItem key={id} orderId={id} stopKey={activeStop} />
        ))}

        {!activeStop && activeOrderIds.length > 1 && (
          <View style={styles.batchSwipeWrap}>
            {mismatchReason ? (
              <View style={[styles.reasonBanner, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name="information-circle" size={18} color={theme.primary} />
                <ThemedText style={[styles.reasonText, { color: theme.primary }]}>
                  {mismatchReason}
                </ThemedText>
              </View>
            ) : activeOrders.length > 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.batchHint}>
                All trips aligned · {statusBreakdown(activeOrders)}
              </ThemedText>
            ) : null}
            <SwipeToConfirm
              key={`batch-swipe-${swipeKey}`}
              label="Swipe to Batch Update"
              busy={batchUpdateMut.isPending}
              disabled={batchUpdateMut.isPending}
              onConfirm={() => {
                const orders = activeOrderIds
                  .map((id) => qc.getQueryData<RiderOrder>(riderKeys.order(id)))
                  .filter((o): o is RiderOrder => Boolean(o));

                if (orders.length === 0 && activeOrderIds.length > 0) {
                  toast.info('Loading orders, please wait?');
                  setSwipeKey((k) => k + 1);
                  return;
                }

                const allTerminal = orders.every((o) => {
                  const s = String(o.orderStatus).toUpperCase();
                  return s === 'ARRIVED' || s === 'DELIVERED' || s === 'COMPLETED';
                });

                if (allTerminal) {
                  dialog.alert(
                    'Finish deliveries one by one',
                    'Every active trip is already arrived (or done). Confirm each delivery individually at the customer.',
                  );
                  setSwipeKey((k) => k + 1);
                  return;
                }

                setShowBatchModal(true);
              }}
            />
          </View>
        )}
      </TabScrollView>

      <BatchUpdateModal
        visible={showBatchModal}
        orders={activeOrders}
        busy={batchUpdateMut.isPending}
        onClose={() => {
          setShowBatchModal(false);
          setSwipeKey((k) => k + 1);
        }}
        onConfirm={async ({ status, orderIds }) => {
          if (status === 'ON_THE_WAY') {
            setShowBatchModal(false);
            const eta = await pickEta();
            if (eta == null) {
              setSwipeKey((k) => k + 1);
              return;
            }
            batchUpdateMut.mutate({ status, orderIds, etaMinutes: eta });
            return;
          }
          batchUpdateMut.mutate({ status, orderIds });
        }}
      />
      {etaPickerModal}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  section: { paddingHorizontal: Layout.screenPadding, marginBottom: Spacing.three },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.five,
  },
  emptyBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Layout.screenPadding,
  },
  emptyIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  emptyTitle: { fontSize: 18, fontFamily: Fonts.extraBold },
  emptySub: { textAlign: 'center', marginTop: Spacing.two, maxWidth: 280, lineHeight: 20 },
  cta: {
    marginTop: Spacing.four,
    borderRadius: Layout.buttonRadius,
    paddingVertical: 14,
    paddingHorizontal: Spacing.four,
  },
  ctaText: { color: '#fff', fontFamily: Fonts.extraBold, fontSize: 15 },
  batchSwipeWrap: {
    marginHorizontal: Layout.screenPadding,
    marginTop: Spacing.two,
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  reasonBanner: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 12,
    padding: 12,
  },
  reasonText: { flex: 1, fontSize: 12, fontFamily: Fonts.medium, lineHeight: 17 },
  batchHint: { marginBottom: 4 },
});
