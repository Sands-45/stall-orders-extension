import React from "react";
import { host } from "@use-stall/extensions/host";
import { motion } from "framer-motion";
import type { UnifiedOrderType, UnifiedPaymentCollectionType } from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CENT, entries, name_of, type Entry } from "../ledger";
import { format_currency, format_date } from "../utils";

const { db, useLiveQuery } = host;

type Props = {
  title: string;
  label: string;
  amount: (entry: Entry) => number;
  base_currency: string;
};

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const LIMIT = 50;

const OrderPicker = ({ title, label, amount, base_currency }: Props) => {
  const navigate = useNavigate();
  const [, set_search_params] = useSearchParams();
  const [query, set_query] = React.useState("");

  const rows = useLiveQuery(
    async () => {
      const [orders, payments] = await Promise.all([
        db.orders.orderBy("created_at").reverse().toArray(),
        db.payments.toArray(),
      ]);
      return entries(orders as UnifiedOrderType[], payments as UnifiedPaymentCollectionType[]);
    },
    [],
    [] as Entry[],
  );

  const term = query.trim().toLowerCase();
  const list = rows
    .filter((entry) => amount(entry) > CENT)
    .filter(
      (entry) =>
        !term ||
        `${entry.order.order_number} ${name_of(entry.order)}`.toLowerCase().includes(term),
    )
    .slice(0, LIMIT);

  return (
    <motion.div
      variants={page_transition_variants}
      initial="initial"
      animate="animate"
      exit="exit"
      key="order-picker"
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
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Pick an order to continue.</p>

          <div className="mt-4 grid gap-4">
            <input
              value={query}
              autoFocus
              onChange={(event) => set_query(event.target.value)}
              placeholder="Search by order number or customer"
              className="h-10 rounded-md border border-border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />

            <div className="grid gap-2">
              {list.map((entry) => (
                <button
                  key={entry.order.id}
                  type="button"
                  onClick={() => set_search_params({ id: entry.order.id })}
                  className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-left hover:bg-muted"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      #{entry.order.order_number}
                      {name_of(entry.order) ? ` · ${name_of(entry.order)}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format_date(entry.order.created_at)} ·{" "}
                      {format_currency(entry.order.total, entry.order.currency || base_currency || "USD")}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-sm font-medium tabular-nums">
                      {format_currency(amount(entry), entry.order.currency || base_currency || "USD")}
                    </p>
                  </div>
                </button>
              ))}
              {list.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">No orders to show.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </motion.div>
  );
};

export default OrderPicker;
