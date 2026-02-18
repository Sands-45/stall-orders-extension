import React from "react";
import { motion } from "framer-motion";
import { useLiveQuery } from "dexie-react-hooks";
import { local_db } from "@use-stall/core";
import type { RuntimeProps, UnifiedOrderType } from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  format_currency,
  format_date,
  safe_to_string,
  to_array,
} from "../../utils";

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const ViewOrderPage = ({ base_currency }: RuntimeProps) => {
  const navigate = useNavigate();
  const [search_params] = useSearchParams();
  const order_id = search_params.get("id") ?? "";

  const order = useLiveQuery(
    () => local_db.orders.get(order_id as never),
    [order_id],
  ) as UnifiedOrderType | undefined;

  if (!order_id) {
    return (
      <div className="h-full w-full flex items-center justify-center p-5">
        <p className="text-sm text-muted-foreground">Missing order id in route.</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="h-full w-full flex items-center justify-center p-5">
        <p className="text-sm text-muted-foreground">Loading order details...</p>
      </div>
    );
  }

  const line_items = to_array<UnifiedOrderType["line_items"][number]>(order.line_items);
  const refunds = to_array<UnifiedOrderType["refunds"][number]>(order.refunds);

  return (
    <motion.div
      variants={page_transition_variants}
      initial="initial"
      animate="animate"
      exit="exit"
      key="view-order"
      className="h-full w-full overflow-hidden overflow-y-auto p-5 flex justify-center"
    >
      <div className="w-full max-w-4xl min-h-full h-fit pb-6">
        <div className="sticky -top-5 z-10 backdrop-blur-sm py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => navigate(`/extensions/orders/refund?id=${order.id}`)}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            Refund
          </button>
        </div>

        <div className="mt-3 grid gap-4">
          <section className="rounded-xl border border-border bg-background p-4">
            <h1 className="text-xl font-semibold">Order #{safe_to_string(order.order_number)}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {safe_to_string(order.status)} • {format_date(order.created_at)}
            </p>

            <div className="mt-3 grid gap-2 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Customer</span>
                <span className="font-medium">{safe_to_string(order.customer_id)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Currency</span>
                <span className="font-medium">{safe_to_string(order.currency || base_currency)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">
                  {format_currency(order.subtotal, order.currency || base_currency || "USD")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Tax</span>
                <span className="font-medium">
                  {format_currency(order.tax, order.currency || base_currency || "USD")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Total</span>
                <span className="font-semibold">
                  {format_currency(order.total, order.currency || base_currency || "USD")}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Items</h2>
            <div className="mt-3 grid gap-2">
              {line_items.length > 0 ? (
                line_items.map((item) => (
                  <div key={item.id} className="rounded-md border border-border p-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium break-words">{safe_to_string(item.title)}</p>
                      <p className="text-xs text-muted-foreground">x{safe_to_string(item.quantity)}</p>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {format_currency(item.total, order.currency || base_currency || "USD")}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No line items found.</p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Refunds</h2>
            <div className="mt-3 grid gap-2">
              {refunds.length > 0 ? (
                refunds.map((refund) => (
                  <div key={refund.id} className="rounded-md border border-border p-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium">{safe_to_string(refund.reason)}</p>
                      <p className="text-xs text-muted-foreground">
                        {format_currency(refund.amount, order.currency || base_currency || "USD")}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{format_date(refund.date)}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No refunds recorded for this order.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </motion.div>
  );
};

export default React.memo(ViewOrderPage);
