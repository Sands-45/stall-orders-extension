import React from "react";
import { db, offline_id, orders, payments, register, session, useLiveQuery } from "@use-stall/host";
import { motion } from "framer-motion";
import type {
  FrontendPaymentMethodType,
  RuntimeProps,
  UnifiedOrderType,
  UnifiedPaymentCollectionType,
} from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format_currency, to_array } from "../../utils";
import { CENT, entry_of, is_closed, name_of, order_ids, rate_of, round } from "../../ledger";
import OrderPicker from "../../components/picker";

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const MANUAL = ["cash", "manual"];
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
      const [rows, methods] = await Promise.all([
        db.payments.where("order_id").anyOf(order_ids(order)).toArray(),
        db.payment_methods.toArray(),
      ]);
      return {
        entry: entry_of(order, rows as UnifiedPaymentCollectionType[]),
        methods: (methods as FrontendPaymentMethodType[]).filter(
          (method) =>
            MANUAL.includes(method.method?.type) &&
            (!method.method.currencies?.length || method.method.currencies.includes(order.currency)),
        ),
      };
    },
    [order_id],
  );

  const [method_id, set_method_id] = React.useState("");
  const [amount, set_amount] = React.useState("");
  const [note, set_note] = React.useState("");
  const [saving, set_saving] = React.useState(false);
  const [error, set_error] = React.useState("");
  const filled = React.useRef("");

  const entry = data?.entry;
  const methods = data?.methods ?? [];
  const method = methods.find((item) => item.id === method_id) ?? methods[0];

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
      : !method
        ? "No cash or manual payment methods on this device"
        : value <= 0
          ? "Enter an amount"
          : value > entry.due + CENT
            ? `You can take up to ${money(entry.due)}`
            : "";

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (issue || !method) return;
    set_saving(true);
    set_error("");
    try {
      const active = await register.active();
      const id = offline_id();
      const now = new Date().toISOString();
      const rate = rate_of(currency);
      const device = session.device();
      const clean = note.trim();
      const row: UnifiedPaymentCollectionType = {
        id,
        order_id: order.id,
        parent_id: "",
        refund_id: "",
        user_id: session.user()?.id ?? "",
        session_id: active?.id ?? "",
        organization: order.organization_id,
        location: session.location()?.id ?? order.location_id,
        created_at: now,
        updated_at: now,
        status: "completed",
        type: "sale",
        amount: { base_currency: session.currency() || currency, currency, rate, value },
        provider_id: method.provider.id,
        config_id: method.provider.config_id,
        external_id: "",
        payment_method: {
          ...method.method,
          name: method.name,
          method_id: method.external_id,
          original_amount: round(value / rate),
          cash: { tendered: value, change: 0 },
          metadata: {},
        },
        note: clean,
        device: { id: device?.id ?? "", name: device?.name ?? "" },
        metadata: {
          stall_offline_id: id,
          stall_offline_created_at: now,
          stall_offline_updated_at: now,
          stall_offline_deleted_at: "",
        },
      };
      await payments.create(row);

      const paid = round(entry.paid + value);
      const settled = paid >= (Number(order.total) || 0) - CENT;
      await orders.update(order.id, {
        status: settled && OPEN.includes(order.status) ? "completed" : order.status,
        payment: {
          ...order.payment,
          total_amount: paid,
          currency,
          date: Date.now(),
          timestamp: now,
          payments: [...to_array<string>(order.payment?.payments), id],
          status: settled ? "paid" : "partially_paid",
        },
        updated_at: now,
      });

      if (method.method.type === "cash" && active) {
        await register.record({
          type: "sale",
          amount: value,
          cash: true,
          payment_method_id: method.id,
          payment_method_name: method.name,
          payment_id: id,
          order_id: order.id,
          note: clean,
        });
      }

      navigate(`/extensions/orders/order?id=${order.id}`);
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
            <div className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Method</span>
              <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
                {methods.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => set_method_id(item.id)}
                    className={`h-8 truncate rounded px-2 text-sm font-medium ${method?.id === item.id ? "bg-background shadow-sm" : "text-muted-foreground"}`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>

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
