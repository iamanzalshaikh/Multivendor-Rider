import { getAnythingItems, orderPickups } from '@/lib/orderDisplay';
import type { PickupStop } from '@/lib/pickupStops';
import type { RiderOrder, RiderOrderItem } from '@/types/rider';

/** Checklist keys for items start with this, so they never clash with shop stop keys. */
const ITEM_KEY_PREFIX = 'item:';

export const itemStopKey = (item: RiderOrderItem): string =>
  `${ITEM_KEY_PREFIX}${item.id ?? item._id ?? item.itemName}`;

/**
 * Items the rider must buy one by one: every Get Anything line, plus the lines bought from a
 * grocery store. The checklist only exists when there are two or more of them.
 */
export function checklistItems(order: RiderOrder): RiderOrderItem[] {
  const all = order.items ?? order.orderItems ?? [];
  const customIds = new Set(getAnythingItems(order).map((i) => i.id ?? i._id));
  const pickups = orderPickups(order);
  const groceryIds = new Set(
    pickups.filter((p) => String(p.businessType ?? '').toUpperCase() === 'GROCERY').map((p) => String(p._id)),
  );

  const list = all.filter((item) => {
    if (String(item.fulfillmentStatus ?? '').toUpperCase() === 'UNAVAILABLE') return false;
    if (customIds.has(item.id ?? item._id)) return true;
    if (item.restaurantId) return groceryIds.has(String(item.restaurantId));
    // Single-store order whose lines carry no store id.
    return pickups.length === 1 && groceryIds.size === 1;
  });
  return list.length >= 2 ? list : [];
}

/** Checklist rows (same shape as shop rows) for the tick-off card. */
export function checklistStops(items: RiderOrderItem[]): PickupStop[] {
  return items.map((item) => {
    const addons = (Array.isArray(item.addons) ? item.addons : [])
      .map((a) => String(a?.name ?? '').trim())
      .filter(Boolean)
      .join(', ');
    return {
      key: itemStopKey(item),
      name: `${item.quantity}× ${item.itemName}`,
      address: addons || undefined,
    };
  });
}
