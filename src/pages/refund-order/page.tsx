import React from "react";
import { host } from "@use-stall/extensions/host";
import { motion } from "framer-motion";
import type { RuntimeProps, UnifiedOrderType } from "@use-stall/types";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format_currency } from "../../utils";
import OrderPicker from "../../components/picker";

const { db, refunds, useLiveQuery } = host;

type Mode = "line_items" | "amount";
type Quote = Awaited<ReturnType<typeof refunds.quote>>;

const page_transition_variants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 16 },
};

const message_of = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const RefundOrderPage = ({ base_currency }: RuntimeProps) => {
  const navigate = useNavigate();
  const [search_params] = useSearchParams();
  const order_id = search_params.get("id") ?? "";

  const order = useLiveQuery(() => db.orders.get(order_id), [order_id]) as
    | UnifiedOrderType
    | undefined;

  const [mode, set_mode] = React.useState<Mode>("line_items");
  const [quantities, set_quantities] = React.useState<Record<string, number>>({});
  const [restock, set_restock] = React.useState(true);
  const [amount, set_amount] = React.useState("");
  const [reason, set_reason] = React.useState("Customer request");
  const [quote, set_quote] = React.useState<Quote | null>(null);
  const [saving, set_saving] = React.useState(false);
  const [error, set_error] = React.useState("");

  const input = React.useMemo(
    () => ({
      order_id,
      refund_type: mode,
      reason,
      amount: mode === "amount" ? Number(amount) || 0 : 0,
      line_items:
        mode === "line_items"
          ? Object.entries(quantities).map(([id, quantity]) => ({ id, quantity, restock }))
          : [],
    }),
    [order_id, mode, reason, amount, quantities, restock],
  );

  React.useEffect(() => {
    if (!order_id) return;
    let live = true;
    const timer = setTimeout(() => {
      refunds
        .quote(input)
        .then((next) => {
          if (!live) return;
          set_quote(next);
          set_error("");
        })
        .catch((e: unknown) => live && set_error(message_of(e, "Refunds need a connection")));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [order_id, input]);

  const currency = quote?.currency || order?.currency || base_currency || "USD";
  const money = (value: number) => format_currency(value, currency);
  const issue = quote?.issues[0] ?? "";

  const step = (id: string, by: number, available: number) =>
    set_quantities((current) => ({
      ...current,
      [id]: Math.min(Math.max((current[id] ?? 0) + by, 0), available),
    }));

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    set_saving(true);
    set_error("");
    try {
      await refunds.create(input);
      navigate(`/extensions/orders/order?id=${order_id}`);
    } catch (e: unknown) {
      set_error(message_of(e, "Failed to refund"));
    } finally {
      set_saving(false);
    }
  };

  if (!order_id) {
    return (
      <OrderPicker
        title="Refund an order"
        label="Refundable"
        amount={(entry) => entry.refundable}
        base_currency={base_currency}
      />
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
            {quote
              ? `Paid ${money(quote.paid)} · Refundable ${money(quote.refundable)}`
              : `Total ${format_currency(order.total, currency)}`}
          </p>

          <form onSubmit={submit} className="mt-4 grid gap-4">
            <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
              {(["line_items", "amount"] as Mode[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => set_mode(value)}
                  className={`h-8 rounded text-sm font-medium ${mode === value ? "bg-background shadow-sm" : "text-muted-foreground"}`}
                >
                  {value === "line_items" ? "Items" : "Amount"}
                </button>
              ))}
            </div>

            {mode === "line_items" ? (
              <div className="grid gap-2">
                {(quote?.lines ?? []).map((line) => (
                  <div
                    key={line.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{line.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {money(line.unit)} · {line.available} of {line.ordered} refundable
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => step(line.id, -1, line.available)}
                        className="size-8 rounded-md border border-border text-sm"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm tabular-nums">
                        {quantities[line.id] ?? 0}
                      </span>
                      <button
                        type="button"
                        onClick={() => step(line.id, 1, line.available)}
                        className="size-8 rounded-md border border-border text-sm"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={restock}
                    onChange={(event) => set_restock(event.target.checked)}
                  />
                  Restock items
                </label>
              </div>
            ) : (
              <label className="grid gap-1">
                <span className="text-xs font-medium text-muted-foreground">Amount</span>
                <input
                  value={amount}
                  inputMode="decimal"
                  onChange={(event) => set_amount(event.target.value)}
                  placeholder={quote ? quote.refundable.toFixed(2) : "0.00"}
                  className="h-10 rounded-md border border-border px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>
            )}

            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Reason</span>
              <textarea
                value={reason}
                onChange={(event) => set_reason(event.target.value)}
                className="min-h-24 rounded-md border border-border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>

            {quote && quote.allocations.length > 0 && (
              <div className="grid gap-1 rounded-md border border-border p-3">
                {quote.allocations.map((allocation) => (
                  <div key={allocation.payment_id} className="flex justify-between gap-3 text-sm">
                    <span className="truncate">
                      {allocation.name} ·{" "}
                      {allocation.route === "provider"
                        ? "refunds to the original payment"
                        : `pay back with ${quote.tenders.find((tender) => tender.id === allocation.tender_id)?.title ?? "manual"}`}
                    </span>
                    <span className="shrink-0 tabular-nums">{money(allocation.amount)}</span>
                  </div>
                ))}
              </div>
            )}

            {(error || issue) && <p className="text-sm text-destructive">{error || issue}</p>}

            <button
              type="submit"
              disabled={saving || !quote || !!issue || !reason.trim()}
              className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-70"
            >
              {saving ? "Refunding..." : `Refund ${money(quote?.amount ?? 0)}`}
            </button>
          </form>
        </section>
      </div>
    </motion.div>
  );
};

export default React.memo(RefundOrderPage);
