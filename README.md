# Open Order Exporter

100% open-source, standalone Manifest V3 Chrome extension for exporting order history from **Sam's Club**, **Walmart**, and **Amazon** directly to **Excel (.xlsx)**, **CSV (.csv)**, and **JSON (.json)**.

- No external servers, no telemetry, no login required.
- All extraction and file generation happen locally in your browser.

## Install in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `open-order-exporter` folder
4. Open your order history on Sam's Club, Walmart, or Amazon and click **Extract Orders**.

## What gets exported (v1.1)
With **Read each order page** ticked, the extension first reads the order list, then opens every order page one by one in a background tab and waits until the order summary (total, tax, fees) and items have fully loaded before reading them.

- **Items sheet / CSV** (one row per item): order ID, order date, order status, item status, canceled (Yes/No), delivery/pickup status text, delivered date, expected date, fulfillment, item # / ASIN, product, quantity, unit price, line total, unit price paid, line total paid, seller, plus the order's units, subtotal, savings, fees, tip, tax and total.
- **Order Summary sheet** (one row per order): total units, canceled units, items subtotal, subtotal, savings, fees (with breakdown), tip, tax, order total, refund, average price per unit, every charge exactly as shown on the page, and an "Items vs Subtotal Check" (OK when the items add up to the page's subtotal).
- Items the store marked unavailable or canceled have `Canceled? = Yes` and a paid amount of 0; they are left out of Total Units.
- The `Details` column says `List only` for any order whose page could not be read; extract again to retry those.

## Purchase List sheet (v1.2)
The Excel file opens on **Purchase List**, in this column order: Order Number, Order Date, Platform, Product Title, Units, Price Per Unit, Tax, Discount, Delivery/ Shipping Charges, Order Total, Delivery date, Shipping Address, Payment Method.

- One row per product. Order Number, Order Date, Platform, Tax, Discount, Delivery/ Shipping Charges, Order Total, Shipping Address and Payment Method are **merged** across all product rows of the same order. Delivery date is merged only when every product of the order has the same date.
- Price Per Unit is the price before discounts, so: Units × Price Per Unit (all products) − Discount + Delivery/ Shipping Charges + Tax = Order Total.
- Canceled / unavailable products are shaded light red and their Delivery date says `Canceled`. Products not delivered yet show `Expected <date>`.
- CSV cannot merge cells, so the order-level values are written on the order's first row only.
- The full detail sheets (**Items (all details)**, **Order Summary**) are still included after it.

### Order Status column (v1.2.1)

The Purchase List sheet now has an **Order Status** column, per product: `Delivered`, `Pickup` (picked up), `In transit`, `Cancelled`. Rare cases keep their own name: `Ready for pickup`, `Processing`, `Returned`, `Refunded`. If every product of an order has the same status the cell is merged.
