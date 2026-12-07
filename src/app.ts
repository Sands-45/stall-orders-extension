import type { StallExtension } from "@use-stall/types";
import { host } from "@use-stall/extensions/host";
import { LOOK_UP } from "./look-up";

const { db, session } = host;

const app: StallExtension = {
  pages: [
    {
      index: false,
      id: "order",
      ui: "order_page",
    },
    {
      index: false,
      id: "refund",
      ui: "refund_page",
    },
    {
      index: false,
      id: "pay",
      ui: "pay_page",
    },
  ],
  lookup: LOOK_UP,
  handlers: {
    mine: () => db.orders.where("staff_id").equals(session.user()?.id ?? "").count(),
  },
};

export default app;
