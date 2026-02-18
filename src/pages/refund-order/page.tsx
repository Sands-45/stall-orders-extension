import React from "react";
import { generate_offline_id, local_db, orders } from "@use-stall/core";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import type { RuntimeProps, UnifiedOrderType } from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format_currency, safe_to_number, to_array } from "../../utils";

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const RefundOrderPage = ({ stall, base_currency }: RuntimeProps) => {
  const navigate = useNavigate();
  const [search_params] = useSearchParams();
  const order_id = search_params.get("id") ?? "";

  const order = useLiveQuery(
    () => local_db.orders.get(order_id as never),
    [order_id],
  ) as UnifiedOrderType | undefined;

  const [amount, set_amount] = React.useState<string>("");
  const [reason, set_reason] = React.useState<string>("Customer request");
  const [saving, set_saving] = React.useState(false);
  const [error_message, set_error_message] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!order) return;
    const total = safe_to_number(order.total);
    const refunded = to_array<{ amount: string | number }>(order.refunds).reduce(
      (acc, item) => acc + safe_to_number(item.amount),
      0,
    );
    const available = Math.max(total - refunded, 0);
    set_amount(available.toFixed(2));
  }, [order]);

  const handle_submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;

    const parsed_amount = safe_to_number(amount);
    if (parsed_amount <= 0) {
      set_error_message("Refund amount must be greater than 0.");
      return;
    }

    set_saving(true);
    set_error_message(null);

    try {
      const current_refunds = to_array<UnifiedOrderType["refunds"][number]>(order.refunds);
      const next_refunds = [
        ...current_refunds,
        {
          id: generate_offline_id("refunds"),
          reason: reason.trim() || "Customer request",
          amount: parsed_amount.toFixed(2),
          date: new Date().toISOString(),
        },
      ];

      const total = safe_to_number(order.total);
      const refunded_sum = next_refunds.reduce(
        (acc, item) => acc + safe_to_number(item.amount),
        0,
      );

      const next_status = refunded_sum >= total ? "refunded" : order.status;

      await orders.update({
        sdk: stall,
        id: order.id,
        data: {
          refunds: next_refunds,
          status: next_status,
        },
      });

      navigate(`/extensions/orders/order?id=${order.id}`);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to save refund";
      set_error_message(message);
    } finally {
      set_saving(false);
    }
  };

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

  return (
    <motion.div
      variants={page_transition_variants}
      initial="initial"
      animate="animate"
      exit="exit"
      key="refund-order"
      className="h-full w-full overflow-hidden overflow-y-auto p-5 flex justify-center"
    >
      <div className="w-full max-w-2xl min-h-full h-fit pb-6">
        <div className="sticky -top-5 z-10 backdrop-blur-sm py-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
          >
            Back
          </button>
        </div>

        <section className="mt-3 rounded-xl border border-border bg-background p-4">
          <h1 className="text-lg font-semibold">Refund Order #{order.order_number}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Total: {format_currency(order.total, order.currency || base_currency || "USD")}
          </p>

          <form onSubmit={handle_submit} className="mt-4 grid gap-4">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Amount</span>
              <input
                value={amount}
                onChange={(event) => set_amount(event.target.value)}
                placeholder="0.00"
                className="h-10 rounded-md border border-border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>

            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Reason</span>
              <textarea
                value={reason}
                onChange={(event) => set_reason(event.target.value)}
                className="min-h-24 rounded-md border border-border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>

            {error_message && <p className="text-sm text-destructive">{error_message}</p>}

            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-70"
            >
              {saving ? "Saving..." : "Submit Refund"}
            </button>
          </form>
        </section>
      </div>
    </motion.div>
  );
};

export default React.memo(RefundOrderPage);
