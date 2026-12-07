import React from "react";
import { host } from "@use-stall/extensions/host";
import { motion } from "framer-motion";
import type {
  RuntimeProps,
  UnifiedOrderType,
  UnifiedPaymentCollectionType,
} from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format_currency, to_array } from "../../utils";
import { CENT, entry_of, is_closed, name_of, order_ids, round } from "../../ledger";
import OrderPicker from "../../components/picker";

const { db, orders, pay, useLiveQuery } = host;

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const OPEN = ["pending", "processing", "on-hold"];

const message_of = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const PayOrderPage = ({ base_currency }: RuntimeProps) => {
  const navigate = useNavigate();
  const [search_params] = useSearchParams();
  const order_id = search_params.get("id") ?? "";

  const data = useLiveQuery(
    async () => {
      const order = (await db.orders.get(order_id)) as UnifiedOrderType | undefined;
      if (!order) return null;
      const rows = await db.payments.where("order_id").anyOf(order_ids(order)).toArray();
      return { entry: entry_of(order, rows as UnifiedPaymentCollectionType[]) };
    },
    [order_id],
  );

  const [amount, set_amount] = React.useState("");
  const [note, set_note] = React.useState("");
  const [saving, set_saving] = React.useState(false);
  const [error, set_error] = React.useState("");
  const filled = React.useRef("");
  const leaving = React.useRef(false);

  const entry = data?.entry;

  React.useEffect(() => {
    if (!entry || filled.current === entry.order.id) return;
    filled.current = entry.order.id;
    set_amount(entry.due.toFixed(2));
  }, [entry]);

  if (!order_id) {
    return (
      <OrderPicker
        title="Pay for an order"
        label="Due"
        amount={(item) => item.due}
        base_currency={base_currency}
      />
    );
  }

  if (!entry) {
    return (
      <div className="h-full w-full flex items-center justify-center p-5">
        <p className="text-sm text-muted-foreground">
          {data === null ? "Order not found." : "Loading order details..."}
        </p>
      </div>
    );
  }

  const order = entry.order;
  const currency = order.currency || base_currency || "USD";
  const money = (value: number) => format_currency(value, currency);
  const value = round(Number(amount) || 0);
  const issue = is_closed(order)
    ? "This order can't take payments"
    : entry.due <= CENT
      ? "Nothing is due on this order"
      : value <= 0
        ? "Enter an amount"
        : value > entry.due + CENT
          ? `You can take up to ${money(entry.due)}`
          : "";
  const view = `/extensions/orders/order?id=${order.id}`;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (issue) return;
    set_saving(true);
    set_error("");
    try {
      const result = await pay({
        order_id: order.id,
        amount: value,
        currency,
        note: note.trim(),
        done: () => {
          leaving.current = true;
          navigate(view);
        },
      });
      const taken = result.payments.filter((payment) => payment.status === "completed");
      if (taken.length) {
        const now = new Date().toISOString();
        const paid = round(entry.paid + result.paid);
        const settled = paid >= (Number(order.total) || 0) - CENT;
        await orders.update(order.id, {
          status: settled && OPEN.includes(order.status) ? "completed" : order.status,
          payment: {
            ...order.payment,
            total_amount: paid,
            currency,
            date: Date.now(),
            timestamp: now,
            payments: [...to_array<string>(order.payment?.payments), ...taken.map((payment) => String(payment.id))],
            status: settled ? "paid" : "partially_paid",
          },
          updated_at: now,
        });
      }
      if (result.status === "completed" && !leaving.current) navigate(view);
    } catch (e: unknown) {
      set_error(message_of(e, "Failed to take payment"));
    } finally {
      set_saving(false);
    }
  };

  return (
    <motion.div
      variants={page_transition_variants}
      initial="initial"
      animate="animate"
      exit="exit"
      key="pay-order"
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
          <h1 className="text-lg font-semibold">
            Pay Order #{order.order_number}
            {name_of(order) ? ` · ${name_of(order)}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Total {money(Number(order.total) || 0)} · Paid {money(entry.paid)} · Due {money(entry.due)}
          </p>

          <form onSubmit={submit} className="mt-4 grid gap-4">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Amount</span>
              <input
                value={amount}
                inputMode="decimal"
                onChange={(event) => set_amount(event.target.value)}
                placeholder={entry.due.toFixed(2)}
                className="h-10 rounded-md border border-border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>

            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Note</span>
              <textarea
                value={note}
                onChange={(event) => set_note(event.target.value)}
                className="min-h-24 rounded-md border border-border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>

            {(error || issue) && <p className="text-sm text-destructive">{error || issue}</p>}

            <button
              type="submit"
              disabled={saving || !!issue}
              className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-70"
            >
              {saving ? "Taking payment..." : `Take ${money(value)}`}
            </button>
          </form>
        </section>
      </div>
    </motion.div>
  );
};

export default React.memo(PayOrderPage);
