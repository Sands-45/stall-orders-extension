import { host } from "@use-stall/extensions/host";
import type { UnifiedOrderType, UnifiedPaymentCollectionType } from "@use-stall/types";
import { to_array } from "./utils";

const { session } = host;

export const CENT = 0.005;

const CLOSED = ["refunded", "cancelled", "failed", "trash"];
const DEAD = ["failed", "cancelled"];

export type Entry = {
  order: UnifiedOrderType;
  paid: number;
  refunded: number;
  due: number;
  refundable: number;
};

export const round = (value: number) => Math.round(value * 100) / 100;

export const rate_of = (currency: string) => {
  const base = session.currency();
  return !currency || currency === base ? 1 : (session.rates()[currency] ?? 1);
};

const value_in = (payment: UnifiedPaymentCollectionType, currency: string) => {
  const value = Math.abs(Number(payment.amount?.value) || 0);
  if (payment.amount?.currency === currency) return value;
  return (value / (Number(payment.amount?.rate) || 1)) * rate_of(currency);
};

export const is_closed = (order: UnifiedOrderType) => CLOSED.includes(order.status);

const is_source = (payment: UnifiedPaymentCollectionType) =>
  payment.status === "completed" && payment.type === "sale";

const is_refund = (payment: UnifiedPaymentCollectionType) =>
  payment.type === "refund" && !DEAD.includes(payment.status);

export const order_ids = (order: UnifiedOrderType) =>
  [...new Set([order.id, order.metadata?.stall_offline_id ?? ""])].filter(Boolean);

export const entry_of = (
  order: UnifiedOrderType,
  payments: UnifiedPaymentCollectionType[],
): Entry => {
  const total = Number(order.total) || 0;
  const sum = (match: (payment: UnifiedPaymentCollectionType) => boolean) =>
    round(payments.filter(match).reduce((acc, payment) => acc + value_in(payment, order.currency), 0));
  const noted = to_array<UnifiedOrderType["refunds"][number]>(order.refunds).reduce(
    (acc, refund) => acc + (Number(refund.amount) || 0),
    0,
  );
  const paid = Math.max(
    sum(is_source),
    Number(order.payment?.total_amount) || 0,
    order.payment?.status === "paid" ? total : 0,
  );
  const refunded = Math.max(sum(is_refund), round(noted));
  return {
    order,
    paid,
    refunded,
    due: round(Math.max(total - paid, 0)),
    refundable: round(Math.max(paid - refunded, 0)),
  };
};

export const entries = (
  orders: UnifiedOrderType[],
  payments: UnifiedPaymentCollectionType[],
): Entry[] => {
  const by = new Map<string, UnifiedPaymentCollectionType[]>();
  for (const payment of payments) {
    if (!payment.order_id) continue;
    by.set(payment.order_id, [...(by.get(payment.order_id) ?? []), payment]);
  }
  return orders
    .filter((order) => !is_closed(order))
    .map((order) => entry_of(order, order_ids(order).flatMap((id) => by.get(id) ?? [])));
};

export const name_of = (order: UnifiedOrderType) =>
  [order.billing?.first_name, order.billing?.last_name].filter(Boolean).join(" ").trim() ||
  order.billing?.company ||
  "";
