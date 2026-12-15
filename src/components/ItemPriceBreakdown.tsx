import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatJmd } from '@/lib/money';

type Addon = { name?: string | null; price?: number | string | null };

type Props = {
  addons?: Addon[] | null;
  /** Price of ONE unit, including add-ons (what the order stores). */
  unitPrice?: number | null;
  quantity: number;
  backupChoiceType?: string | null;
  backupItemName?: string | null;
};

const PREFIX =
  /^(Portion|Size|Weight|Pack Size|Topping|Extra|Extra Topping|Side|Add Side|Drink|Add Drink):\s*/i;

/** Every add-on of an order line with its price, so the rider sees exactly what the customer ordered. */
export function ItemPriceBreakdown({
  addons,
  unitPrice,
  quantity,
  backupChoiceType,
  backupItemName,
}: Props) {
  const theme = useTheme();
  const list = (Array.isArray(addons) ? addons : []).filter((a) => a && String(a.name ?? '').trim());
  const backupText =
    backupChoiceType === 'NO_SUBSTITUTE'
      ? 'If out of stock: no substitute, remove it'
      : backupChoiceType === 'ITEM'
        ? `If out of stock: replace with ${backupItemName || 'the chosen item'}`
        : null;
  if (!list.length && !backupText) return null;

  const unit = Number(unitPrice ?? 0);
  const addonTotal = list.reduce((sum, a) => sum + Number(a.price || 0), 0);
  const base = Math.max(0, unit - addonTotal);

  return (
    <View style={styles.wrap}>
      {list.length > 0 ? (
        <>
          {base > 0 ? (
            <View style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                Base price
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatJmd(base)}
              </ThemedText>
            </View>
          ) : null}
          {list.map((a, i) => {
            const label = String(a.name).replace(PREFIX, '').trim() || String(a.name);
            const fee = Number(a.price || 0);
            return (
              <View key={`${label}-${i}`} style={styles.row}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                  + {label}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {fee > 0 ? formatJmd(fee) : 'Included'}
                </ThemedText>
              </View>
            );
          })}
          {quantity > 1 && unit > 0 ? (
            <View style={styles.row}>
              <ThemedText type="small" style={[styles.label, styles.bold]}>
                {formatJmd(unit)} each × {quantity}
              </ThemedText>
              <ThemedText type="small" style={styles.bold}>
                {formatJmd(unit * quantity)}
              </ThemedText>
            </View>
          ) : null}
        </>
      ) : null}
      {backupText ? (
        <ThemedText type="small" style={[styles.bold, { color: theme.primary, marginTop: 2 }]}>
          {backupText}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4, gap: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { flex: 1 },
  bold: { fontFamily: Fonts.bold },
});
