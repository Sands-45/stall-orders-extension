# Stall Orders Extension

This extension provides order lookup, order details, and refund capture flows in Stall Flex.

## What It Supports
- Lookup list of orders from local source (`orders`).
- View order details.
- Capture order refunds.

## Lookup Actions
- `View Order`
- `Refund Order`

## Routes
- `/extensions/orders/order?id=<order_id>`
- `/extensions/orders/refund?id=<order_id>`

## Commands
```bash
bun install
bun run dev
bun run check
bun run build
```
