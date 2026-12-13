/* Made by Basit · © Basit */
/*! Open Order Exporter | Author: Basit | (c) 2026 Basit */
(() => {
  // ---------- column definitions ----------
  // type: "money" -> 0.00, "num" -> plain number, "text" otherwise
  const ITEM_COLUMNS = [
    ["Store", "text", 11, (o) => o.store],
    ["Order ID", "id", 22, (o) => o.orderId],
    ["Order Date", "text", 12, (o) => o.orderDate],
    ["Order Status", "text", 18, (o) => o.status || o.orderType],
    ["Item Status", "text", 16, (o, it) => (it ? it.status : "")],
    ["Canceled?", "text", 10, (o, it) => (it ? (it.canceled ? "Yes" : "No") : o.isCanceled ? "Yes" : "")],
    ["Delivery / Pickup Status", "text", 30, (o, it) => (it && it.statusText) || o.statusText],
    ["Delivered Date", "text", 13, (o, it) => (it ? it.deliveredDate : o.deliveredDate)],
    ["Expected Date", "text", 13, (o, it) => (it ? it.expectedDate : o.expectedDate)],
    ["Fulfillment", "text", 12, (o, it) => (it && it.fulfillment) || o.fulfillment],
    ["Item # / ASIN", "text", 14, (o, it) => (it ? it.itemNumber : "")],
    ["Product Description", "text", 60, (o, it) => (it ? it.title : "")],
    ["Quantity (Units)", "num", 10, (o, it) => (it ? it.quantity : "")],
    ["Unit Price", "money", 11, (o, it) => (it ? it.unitPrice : "")],
    ["Line Total", "money", 11, (o, it) => (it ? it.lineTotal : "")],
    ["Unit Price Paid", "money", 11, (o, it) => (it ? it.paidUnitPrice : "")],
    ["Line Total Paid", "money", 11, (o, it) => (it ? it.paidLineTotal : "")],
    ["Seller", "text", 16, (o, it) => (it ? it.seller : "")],
    ["Order Total Units", "num", 10, (o) => o.totalUnits],
    ["Order Subtotal", "money", 11, (o) => o.subtotal],
    ["Order Savings", "money", 11, (o) => o.discount],
    ["Order Fees (Shipping/Delivery)", "money", 12, (o) => o.fees],
    ["Order Tip", "money", 9, (o) => o.tip],
    ["Order Tax", "money", 10, (o) => o.tax],
    ["Order Total", "money", 11, (o) => o.orderTotal],
    ["Payment Method", "text", 30, (o) => o.paymentMethod],
    ["Ship To", "text", 40, (o) => o.shippingAddress || o.recipient],
    ["Pickup Location", "text", 30, (o) => o.pickupLocation],
    ["Account Label", "text", 12, (o) => o.accountLabel],
    ["Details", "text", 11, (o) => (o.detailsFetched ? "Order page" : "List only")],
    ["Order URL", "text", 30, (o) => o.orderUrl],
    ["Product URL", "text", 30, (o, it) => (it ? it.url : "")],
    ["Product Image", "text", 30, (o, it) => (it ? it.image : "")]
  ];

  const SUMMARY_COLUMNS = [
    ["Store", "text", 11, (o) => o.store],
    ["Order ID", "id", 22, (o) => o.orderId],
    ["Order Date", "text", 12, (o) => o.orderDate],
    ["Order Status", "text", 18, (o) => o.status || o.orderType],
    ["Canceled?", "text", 10, (o) => (o.isCanceled ? "Yes" : (o.canceledUnits || 0) > 0 ? "Partly" : "No")],
    ["Delivery / Pickup Status", "text", 34, (o) => o.statusText],
    ["Delivered Date", "text", 13, (o) => o.deliveredDate],
    ["Expected Date", "text", 13, (o) => o.expectedDate],
    ["Fulfillment", "text", 14, (o) => o.fulfillment],
    ["Item Lines", "num", 8, (o) => (Array.isArray(o.items) ? o.items.length : 0)],
    ["Total Units", "num", 9, (o) => o.totalUnits],
    ["Canceled Units", "num", 9, (o) => o.canceledUnits],
    ["Items Subtotal", "money", 11, (o) => o.itemsSubtotal],
    ["Subtotal", "money", 11, (o) => o.subtotal],
    ["Savings / Discount", "money", 11, (o) => o.discount],
    ["Fees (Shipping/Delivery)", "money", 11, (o) => o.fees],
    ["Fee Breakdown", "text", 30, (o) => o.feeBreakdown],
    ["Tip", "money", 8, (o) => o.tip],
    ["Tax", "money", 9, (o) => o.tax],
    ["Order Total", "money", 11, (o) => o.orderTotal],
    ["Refund", "money", 9, (o) => o.refund],
    ["Avg Price per Unit (Total / Units)", "money", 12, (o) =>
      typeof o.orderTotal === "number" && o.totalUnits > 0 ? Math.round((o.orderTotal / o.totalUnits) * 100) / 100 : ""],
    ["All Charges (as on page)", "text", 50, (o) => o.chargesText],
    ["Items vs Subtotal Check", "text", 14, (o) => o.itemsCheck],
    ["Payment Method", "text", 30, (o) => o.paymentMethod],
    ["Ship To", "text", 40, (o) => o.shippingAddress || o.recipient],
    ["Pickup Location", "text", 30, (o) => o.pickupLocation],
    ["Account Label", "text", 12, (o) => o.accountLabel],
    ["Details", "text", 11, (o) => (o.detailsFetched ? "Order page" : "List only")],
    ["Order URL", "text", 30, (o) => o.orderUrl]
  ];

  function cellValue(type, v) {
    if (v === null || v === undefined) return "";
    if (type === "money" || type === "num") {
      return v !== "" && Number.isFinite(Number(v)) ? Number(v) : "";
    }
    return String(v);
  }

  function rowsFor(columns, orders, perItem) {
    const rows = [];
    for (const o of orders) {
      if (!perItem) {
        rows.push(columns.map(([, type, , fn]) => cellValue(type, fn(o, null))));
        continue;
      }
      const items = Array.isArray(o.items) && o.items.length > 0 ? o.items : [null];
      for (const it of items) rows.push(columns.map(([, type, , fn]) => cellValue(type, fn(o, it))));
    }
    return rows;
  }

  function flattenOrders(orders) {
    return rowsFor(ITEM_COLUMNS, orders, true);
  }

  function summarizeOrders(orders) {
    return rowsFor(SUMMARY_COLUMNS, orders, false);
  }

  function colIndex(columns, name) {
    return columns.findIndex((c) => c[0] === name);
  }

  // Totals row under the items sheet (units and paid amounts exclude canceled items)
  function buildFooterRows(flatRows) {
    const qi = colIndex(ITEM_COLUMNS, "Quantity (Units)");
    const pi = colIndex(ITEM_COLUMNS, "Line Total Paid");
    const ci = colIndex(ITEM_COLUMNS, "Canceled?");
    const di = colIndex(ITEM_COLUMNS, "Product Description");
    let lines = 0;
    let units = 0;
    let paid = 0;
    for (const r of flatRows) {
      if (!r[di]) continue;
      lines++;
      if (r[ci] === "Yes") continue;
      if (typeof r[qi] === "number") units += r[qi];
      if (typeof r[pi] === "number") paid += r[pi];
    }
    const label = new Array(ITEM_COLUMNS.length).fill("");
    label[0] = "Item Lines";
    label[qi] = "Total Units";
    label[pi] = "Total Paid";
    const val = new Array(ITEM_COLUMNS.length).fill("");
    val[0] = lines;
    val[qi] = Math.round(units * 100) / 100;
    val[pi] = Math.round(paid * 100) / 100;
    return [new Array(ITEM_COLUMNS.length).fill(""), label, val];
  }

  // ---------- CSV ----------
  function escapeCsvCell(val, type) {
    let s = val === null || val === undefined ? "" : String(val);
    // keep long numeric order IDs as text in Excel
    if (type === "id" && /^\d{12,}$/.test(s)) return `="${s}"`;
    if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  // ---------- "Purchase List" format (the user's Google Sheet layout) ----------
  // One row per product. Order-level cells are merged across that order's product rows.
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function isIso(v) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
  }
  function prettyDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return `${MON[m - 1]} ${d}, ${y}`;
  }

  function deliveryCell(o, it) {
    const src = it || o;
    if (it ? it.canceled : o.isCanceled) return "Cancelled";
    if (src.deliveredDate) return src.deliveredDate;
    if (src.expectedDate) return `Expected ${prettyDate(src.expectedDate)}`;
    return src.statusText || src.status || "";
  }

  // Simple status for the Purchase List: Delivered / Pickup / In transit / Cancelled
  // (rare ones kept by name: Ready for pickup, Processing, Returned, Refunded)
  function simpleStatus(raw) {
    const t = String(raw || "").toLowerCase();
    if (!t) return "";
    if (/^cancel/.test(t)) return "Cancelled";
    if (/^picked up/.test(t)) return "Pickup";
    if (/^delivered/.test(t)) return "Delivered";
    if (/^partially delivered/.test(t)) return "Partially delivered";
    if (/^(in transit|in progress)/.test(t)) return "In transit";
    if (/^ready for pickup/.test(t)) return "Ready for pickup";
    if (/^processing/.test(t)) return "Processing";
    if (/^returned/.test(t)) return "Returned";
    if (/^refunded/.test(t)) return "Refunded";
    return String(raw).replace(/\s*\(some items canceled\)\s*$/i, "");
  }

  function statusCell(o, it) {
    if (it) return it.canceled ? "Cancelled" : simpleStatus(it.status) || simpleStatus(o.status);
    return o.isCanceled ? "Cancelled" : simpleStatus(o.status);
  }

  function addressCell(o) {
    const parts = [];
    if (o.shippingAddress || o.recipient) parts.push(o.shippingAddress || o.recipient);
    if (o.pickupLocation) parts.push(`Pickup: ${o.pickupLocation}`);
    return parts.join(" | ");
  }

  // [header, width, kind, scope, getter]
  // scope: "order" = merged for the whole order, "item" = per product,
  //        "same" = per product, merged when every product of the order has the same value
  const PL_COLUMNS = [
    ["Order Number", 22, "text", "order", (o) => o.orderId],
    ["Order Date", 14, "date", "order", (o) => o.orderDate],
    ["Platform", 11, "text", "order", (o) => o.store],
    ["Product Title", 60, "text", "item", (o, it) => (it ? it.title : "(items not listed)")],
    ["Units", 8, "num", "item", (o, it) => (it ? it.quantity : "")],
    ["Price Per Unit", 13, "money", "item", (o, it) => (it ? (it.unitPrice ?? it.paidUnitPrice) : "")],
    // Once the order page was read, a charge that is not on the page really is 0 (not "missing")
    ["Tax", 10, "money", "order", (o) => o.tax ?? (o.detailsFetched ? 0 : "")],
    ["Discount", 11, "money", "order", (o) => o.discount ?? (o.detailsFetched ? 0 : "")],
    ["Delivery/ Shipping Charges", 14, "money", "order", (o) => o.fees ?? (o.detailsFetched ? 0 : "")],
    ["Order Total", 12, "money", "order", (o) => o.orderTotal],
    ["Order Status", 16, "text", "same", (o, it) => statusCell(o, it)],
    ["Delivery date", 20, "date", "same", (o, it) => deliveryCell(o, it)],
    ["Shipping Address", 42, "text", "order", (o) => addressCell(o)],
    ["Payment Method", 32, "text", "order", (o) => o.paymentMethod]
  ];

  // Returns [{ rows: [[{v, kind, canceled}]], merges: [colIdx...] }] per order
  function purchaseListBlocks(orders) {
    return orders.map((o) => {
      const items = Array.isArray(o.items) && o.items.length > 0 ? o.items : [null];
      const rows = items.map((it) =>
        PL_COLUMNS.map(([, , kind, scope, fn]) => {
          let v = fn(o, it);
          if (v === null || v === undefined) v = "";
          if ((kind === "money" || kind === "num") && v !== "") v = Number.isFinite(Number(v)) ? Number(v) : "";
          return { v, kind, canceled: scope !== "order" && !!(it && it.canceled) };
        })
      );
      const merges = [];
      if (rows.length > 1) {
        PL_COLUMNS.forEach(([, , , scope], c) => {
          if (scope === "order") merges.push(c);
          else if (scope === "same" && rows.every((r) => String(r[c].v) === String(rows[0][c].v))) merges.push(c);
        });
      }
      return { rows, merges };
    });
  }

  // CSV cannot merge cells: order-level values are written on the order's first row only,
  // so adding up the Tax / Order Total columns never counts an order twice.
  function toCSV(orders) {
    const lines = [PL_COLUMNS.map((c) => escapeCsvCell(c[0])).join(",")];
    for (const block of purchaseListBlocks(orders)) {
      block.rows.forEach((row, r) => {
        lines.push(
          row
            .map((cell, c) => {
              if (r > 0 && block.merges.includes(c)) return "";
              const v = cell.kind === "date" && isIso(cell.v) ? prettyDate(cell.v) : cell.v;
              return escapeCsvCell(v, c === 0 ? "id" : "");
            })
            .join(",")
        );
      });
    }
    return new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  }

  function toJSON(orders, meta = {}) {
    const payload = {
      exporter: "Open Order Exporter",
      author: "Basit",
      exportedAt: new Date().toISOString(),
      orderCount: orders.length,
      ...meta,
      orders
    };
    return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  }

  // -------------------- PURE-JS XLSX (MULTI-SHEET OOXML + ZIP STORE) --------------------
  function xmlEscape(str) {
    return String(str)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colName(idx) {
    let n = idx + 1;
    let s = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function excelSerial(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
  }

  // Style ids (see styles.xml in toXLSX):
  // 1 header | 2 text | 3 money | 4 date | 5 number | 6-9 same as 2-5 with red fill (canceled item)
  const PL_STYLE = { text: 2, money: 3, date: 4, num: 5 };

  function buildPurchaseListXml(orders) {
    const blocks = purchaseListBlocks(orders);
    let xml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      "<cols>" +
      PL_COLUMNS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[1]}" customWidth="1"/>`).join("") +
      '</cols><sheetData><row r="1" ht="30" customHeight="1">' +
      PL_COLUMNS.map((c, i) => `<c r="${colName(i)}1" s="1" t="inlineStr"><is><t>${xmlEscape(c[0])}</t></is></c>`).join("") +
      "</row>";

    const mergeRefs = [];
    let rowNum = 2;
    for (const block of blocks) {
      const first = rowNum;
      const last = rowNum + block.rows.length - 1;
      block.rows.forEach((row, r) => {
        xml += `<row r="${rowNum}">`;
        row.forEach((cell, c) => {
          const ref = `${colName(c)}${rowNum}`;
          const kind = cell.kind === "date" && !isIso(cell.v) ? "text" : cell.kind;
          const s = PL_STYLE[kind] + (cell.canceled ? 4 : 0);
          const hidden = r > 0 && block.merges.includes(c); // covered by a merged cell
          const v = cell.v;
          if (hidden || v === "") {
            xml += `<c r="${ref}" s="${s}"/>`;
          } else if (cell.kind === "date" && isIso(v)) {
            xml += `<c r="${ref}" s="${s}"><v>${excelSerial(v)}</v></c>`;
          } else if (typeof v === "number") {
            xml += `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
          } else {
            xml += `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`;
          }
        });
        xml += "</row>";
        rowNum++;
      });
      for (const c of block.merges) mergeRefs.push(`${colName(c)}${first}:${colName(c)}${last}`);
    }
    xml += "</sheetData>";
    if (mergeRefs.length) {
      xml += `<mergeCells count="${mergeRefs.length}">${mergeRefs.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`;
    }
    xml += "</worksheet>";
    return xml;
  }

  function buildSheetXml(columns, rows) {
    let xml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      "<cols>" +
      columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[2]}" customWidth="1"/>`).join("") +
      "</cols><sheetData>";

    const allRows = [columns.map((c) => c[0]), ...rows];
    for (let r = 0; r < allRows.length; r++) {
      const rowNum = r + 1;
      xml += `<row r="${rowNum}">`;
      const row = allRows[r];
      for (let c = 0; c < row.length; c++) {
        const ref = `${colName(c)}${rowNum}`;
        const val = row[c];
        if (val === "" || val === null || val === undefined) continue;
        const style = r === 0 ? ' s="1"' : columns[c] && columns[c][1] === "money" ? ' s="10"' : "";
        if (typeof val === "number" && Number.isFinite(val)) {
          xml += `<c r="${ref}"${style}><v>${val}</v></c>`;
        } else {
          xml += `<c r="${ref}"${r === 0 ? ' s="1"' : ""} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`;
        }
      }
      xml += "</row>";
    }
    const lastCol = colName(columns.length - 1);
    xml += `</sheetData><autoFilter ref="A1:${lastCol}${Math.max(allRows.length, 1)}"/></worksheet>`;
    return xml;
  }

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function createZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : encoder.encode(entry.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new ArrayBuffer(30);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localParts.push(new Uint8Array(localHeader), nameBytes, dataBytes);

      const centralHeader = new ArrayBuffer(46);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);

      centralParts.push(new Uint8Array(centralHeader), nameBytes);
      offset += 30 + nameBytes.length + size;
    }

    let centralSize = 0;
    for (const p of centralParts) centralSize += p.length;

    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
  }

  function toXLSX(orders) {
    const SHEETS = [
      { name: "Purchase List", xml: buildPurchaseListXml(orders) },
      { name: "Items (all details)", xml: null },
      { name: "Order Summary", xml: buildSheetXml(SUMMARY_COLUMNS, summarizeOrders(orders)) }
    ];
    const flatRows = flattenOrders(orders);
    SHEETS[1].xml = buildSheetXml(ITEM_COLUMNS, [...flatRows, ...buildFooterRows(flatRows)]);

    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      SHEETS.map(
        (s, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      ).join("") +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      "</Types>";

    const rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      "</Relationships>";

    // File > Properties shows the author (Basit)
    const nowIso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const coreProps =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      "<dc:title>Purchase List</dc:title><dc:creator>Basit</dc:creator><cp:lastModifiedBy>Basit</cp:lastModifiedBy>" +
      "<dc:description>Exported with Open Order Exporter by Basit</dc:description>" +
      `<dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>` +
      `<dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>` +
      "</cp:coreProperties>";
    const appProps =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      "<Application>Open Order Exporter by Basit</Application><Company>Basit</Company>" +
      "</Properties>";

    const workbook =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      "<sheets>" +
      SHEETS.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
      "</sheets>" +
      "</workbook>";

    const workbookRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      SHEETS.map(
        (s, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      ).join("") +
      `<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      "</Relationships>";

    // 0 default | 1 header | 2 text | 3 money | 4 date | 5 number | 6-9 = 2-5 with red fill | 10 money (plain sheets)
    const cell = (numFmt, fill, extra) =>
      `<xf numFmtId="${numFmt}" fontId="0" fillId="${fill}" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">${extra}</xf>`;
    const vTop = (h) => `<alignment vertical="center"${h ? ` horizontal="${h}"` : ""} wrapText="1"/>`;
    const styles =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="mmm d, yyyy"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFE1E1"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right>' +
      '<top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="11">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf>' +
      cell(0, 0, vTop("")) +
      cell(164, 0, vTop("right")) +
      cell(165, 0, vTop("left")) +
      cell(0, 0, vTop("center")) +
      cell(0, 3, vTop("")) +
      cell(164, 3, vTop("right")) +
      cell(165, 3, vTop("left")) +
      cell(0, 3, vTop("center")) +
      '<xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      "</cellXfs>" +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>";

    return createZip([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "docProps/core.xml", data: coreProps },
      { name: "docProps/app.xml", data: appProps },
      { name: "xl/workbook.xml", data: workbook },
      { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
      { name: "xl/styles.xml", data: styles },
      ...SHEETS.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml }))
    ]);
  }

  window.OpenExporters = { flattenOrders, summarizeOrders, purchaseListBlocks, toCSV, toJSON, toXLSX, ITEM_COLUMNS, SUMMARY_COLUMNS, PL_COLUMNS };
})();
