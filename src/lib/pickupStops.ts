import { formatPickupAddress, getAnythingItems, orderPickups } from '@/lib/orderDisplay';
import type { RiderOrder, RiderOrderItem } from '@/types/rider';

/** Stop key used for Get Anything lines (items bought from any shop). */
export const ANY_SHOP_KEY = '__any_shop__';

export type PickupStop = { key: string; name: string; address?: string };

/**
 * Locations the rider must visit for one order: one per shop, plus "Any shop" when the
 * order has Get Anything lines.
 */
export function pickupStops(order: RiderOrder): PickupStop[] {
  const stops: PickupStop[] = [];
  const seen = new Set<string>();
  for (const pickup of orderPickups(order)) {
    const key = String(pickup._id ?? '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    stops.push({ key, name: pickup.restaurantName || 'Shop', address: formatPickupAddress(pickup) });
  }
  if (getAnythingItems(order).length) {
    stops.push({ key: ANY_SHOP_KEY, name: 'Any shop (Get Anything)', address: 'Items the customer listed' });
  }
  return stops;
}

/** Items to collect at one stop. Single-shop orders put all store items at their one stop. */
export function itemsAtStop(order: RiderOrder, stopKey: string): RiderOrderItem[] {
  if (stopKey === ANY_SHOP_KEY) return getAnythingItems(order);
  const all = order.items ?? order.orderItems ?? [];
  const anyShop = new Set(getAnythingItems(order).map((i) => i.id ?? i._id));
  const storeItems = all.filter((i) => !anyShop.has(i.id ?? i._id));
  const stops = pickupStops(order).filter((s) => s.key !== ANY_SHOP_KEY);
  if (stops.length === 0) return storeItems;
  // Single-shop order: its items belong to that one shop only (never to another shop's filter).
  if (stops.length === 1) return stops[0].key === stopKey ? storeItems : [];
  return storeItems.filter((i) => i.restaurantId === stopKey);
}

/** Only orders with more than one pickup location get the tick-off checklist. */
export function isMultiLocationOrder(order: RiderOrder): boolean {
  return pickupStops(order).length > 1;
}
