/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ExtensionLookupGroup } from "@use-stall/types";

export const LOOK_UP: ExtensionLookupGroup[] = [
  {
    id: "orders",
    title: "Orders",
    description: "A list of all your orders",
    data_origin: "local",
    filters: [],
    sorting: {
      key: "created_at",
      order: "desc",
    },
    source: "orders",
    keys: {
      id: "id",
      image: "profile",
      fallback: "./icons/orders.png",
      title: {
        value: "#{{order_number}}",
        format: "string",
      },
      description: {
        value: "{{created_at}}",
        format: "date",
      },
      right: {
        value: "{{status}}",
        format: "status",
      },
    },
    actions: [
      {
        id: "view-order",
        label: "View Order",
        close_on_complete: true,
        reopen_on_return: true,
        run: ({ item, helpers }) => {
          if (!item?.id) return;
          helpers.navigate(`/extensions/orders/order?id=${item.id}`);
        },
      },
      {
        id: "refund-order",
        label: "Refund Order",
        close_on_complete: true,
        reopen_on_return: true,
        run: ({ item, helpers }) => {
          if (!item?.id) return;
          helpers.navigate(`/extensions/orders/refund?id=${item.id}`);
        },
      },
    ],
  },
];
