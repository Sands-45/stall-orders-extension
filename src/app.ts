import type { StallExtension } from "@use-stall/types";
import { LOOK_UP } from "./look-up";

const app: StallExtension = {
  pages: [
    {
      index: false,
      id: "order",
      title: "Order",
      description: "Order details",
      ui: "order_page",
    },
    {
      index: false,
      id: "refund",
      title: "Refund",
      description: "Refund order",
      ui: "refund_page",
    },
  ],
  lookup: LOOK_UP,
};

export default app;
