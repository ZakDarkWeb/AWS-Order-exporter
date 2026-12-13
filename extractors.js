/* Made by Basit · © Basit */
/*! Open Order Exporter | Author: Basit | (c) 2026 Basit */
(() => {
  if (window.__openOrderExporter) return;

  let abortRequested = false;

  // ==================== GENERIC HELPERS ====================
  function cleanText(el) {
    return (el && el.textContent ? el.textContent : "").replace(/\s+/g, " ").trim();
  }

  function parseMoney(str) {
    if (typeof str === "number") return { amount: Number.isFinite(str) ? str : null, currency: "USD" };
    const text = String(str || "").replace(/[−–]/g, "-").trim();
    const match = text.match(/(-?)\s*([$£€₹¥]|CAD|USD|GBP|EUR|AUD)?\s*(-?[\d,]+\.\d{1,2}|\d[\d,]*)/i);
    if (!match) return { amount: null, currency: "USD" };
    const sign = match[1] === "-" || match[3].startsWith("-") ? -1 : 1;
    const sym = (match[2] || "$").toUpperCase();
    const currencyMap = { "$": "USD", "£": "GBP", "€": "EUR", "₹": "INR", "¥": "JPY" };
    const currency = currencyMap[sym] || sym;
    const num = parseFloat(match[3].replace(/[-,]/g, ""));
    return { amount: Number.isFinite(num) ? sign * num : null, currency };
  }

  const PURE_MONEY_RE = /^[-−–]?\s*[$£€₹¥]\s?[\d,]+(\.\d{1,2})?$/;
  function isPureMoney(line) {
    return PURE_MONEY_RE.test(line) || /^free$/i.test(line);
  }
  function moneyOfLine(line) {
    return /^free$/i.test(line) ? 0 : parseMoney(line).amount;
  }

  function round2(n) {
    return typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  function sumOrNull(values) {
    const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
    return nums.length ? round2(nums.reduce((a, b) => a + b, 0)) : null;
  }

  function detectStore(hostname) {
    const h = hostname.toLowerCase();
    if (h.includes("samsclub.")) return "samsclub";
    if (h.includes("walmart.")) return "walmart";
    if (h.includes("amazon.")) return "amazon";
    return "unknown";
  }

  function absolutize(url, base) {
    if (!url) return "";
    try {
      return new URL(url, base).href;
    } catch {
      return url;
    }
  }

  function isBotChallenge(htmlOrDoc) {
    const text =
      typeof htmlOrDoc === "string"
        ? htmlOrDoc
        : htmlOrDoc && htmlOrDoc.body
          ? htmlOrDoc.body.textContent || ""
          : "";
    const lower = text.toLowerCase();
    return (
      lower.includes("enter the characters you see below") ||
      lower.includes("robot check") ||
      lower.includes("verify you are human") ||
      lower.includes("validatecaptcha") ||
      lower.includes("px-captcha") ||
      lower.includes("are you a human")
    );
  }

  function politeDelay(minMs = 1400, maxMs = 2400) {
    const ms = Math.floor(minMs + Math.random() * (maxMs - minMs));
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function extractItemNumberFromUrl(url) {
    if (!url) return "";
    const m = url.match(/\/(?:ip|dp|gp\/product)\/(?:[^/?#]+\/)?([A-Za-z0-9]{6,})/);
    return m ? m[1] : "";
  }

  // Text of every text node under root, in document order (one entry per node).
  function textLines(root, skipSelector) {
    const out = [];
    if (!root) return out;
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) {
          const t = c.textContent.replace(/\s+/g, " ").trim();
          if (t) out.push(t);
        } else if (c.nodeType === 1) {
          const tag = c.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "svg" || tag === "SVG") continue;
          if (skipSelector && c.matches && c.matches(skipSelector)) continue;
          walk(c);
        }
      }
    };
    walk(root);
    return out;
  }

  // ==================== DATES & STATUS ====================
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const WEEKDAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }
  function isoOf(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function dateFromIso(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function addDays(d, n) {
    const x = startOfDay(d);
    x.setDate(x.getDate() + n);
    return x;
  }
  function monthIndex(word) {
    const k = String(word || "").slice(0, 3).toLowerCase();
    return k in MONTHS ? MONTHS[k] : -1;
  }

  // Absolute dates that include a year -> "YYYY-MM-DD"
  function normalizeDate(text) {
    const t = String(text || "");
    let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
    if (m && monthIndex(m[1]) >= 0) return isoOf(new Date(+m[3], monthIndex(m[1]), +m[2]));
    m = t.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);
    if (m && monthIndex(m[2]) >= 0) return isoOf(new Date(+m[3], monthIndex(m[2]), +m[1]));
    m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return isoOf(new Date(y, +m[1] - 1, +m[2]));
    }
    return "";
  }

  // Dates inside status text such as "Delivered on Dec 11", "Picked up Tue, Dec 8, 9:05pm",
  // "Arriving today", "Now arriving Wednesday". Year is inferred from the order date.
  function resolveStatusDate(text, refDate, baseIso) {
    const t = String(text || "").toLowerCase();
    if (!t) return "";
    const ref = startOfDay(refDate || new Date());
    const abs = normalizeDate(text);
    if (abs) return abs;
    if (/\btoday\b/.test(t)) return isoOf(ref);
    if (/\byesterday\b/.test(t)) return isoOf(addDays(ref, -1));
    if (/\btomorrow\b/.test(t)) return isoOf(addDays(ref, 1));
    const m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/);
    if (m) {
      const mon = MONTHS[m[1]];
      const day = +m[2];
      const base = dateFromIso(baseIso) || ref;
      let best = null;
      for (const y of [base.getFullYear() - 1, base.getFullYear(), base.getFullYear() + 1]) {
        const cand = new Date(y, mon, day);
        if (!best || Math.abs(cand - base) < Math.abs(best - base)) best = cand;
      }
      return isoOf(best);
    }
    const w = t.match(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/);
    if (w) {
      const target = WEEKDAYS[w[1]];
      const future = /arriv|expected|estimated|\bby\b|will/.test(t);
      for (let i = 0; i < 7; i++) {
        const d = addDays(ref, future ? i : -i);
        if (d.getDay() === target) return isoOf(d);
      }
    }
    return "";
  }

  function classifyStatus(text) {
    const t = String(text || "").toLowerCase();
    if (!t) return "";
    if (/cancel/.test(t)) return "Canceled";
    if (/unavailable|out of stock|not available/.test(t)) return "Canceled";
    if (/refund/.test(t)) return "Refunded";
    if (/\breturn(ed)?\b/.test(t) && !/eligible|return items|return window|start a return/.test(t)) return "Returned";
    if (/picked up/.test(t)) return "Picked up";
    if (/delivered/.test(t) && !/not delivered|undeliver/.test(t)) return "Delivered";
    if (/ready for pickup|\bready\b/.test(t)) return "Ready for pickup";
    if (/arriv|on the way|out for delivery|shipped|in transit|on its way/.test(t)) return "In transit";
    if (/preparing|processing|placed|not yet shipped|received|in progress/.test(t)) return "Processing";
    return "Other";
  }

  function isDoneStatus(cls) {
    return cls === "Delivered" || cls === "Picked up";
  }
  function isCanceledStatus(cls) {
    return cls === "Canceled";
  }

  function itemDates(statusText, cls, refDate, orderIso) {
    const d = resolveStatusDate(statusText, refDate, orderIso);
    return {
      deliveredDate: isDoneStatus(cls) ? d : "",
      expectedDate: !isDoneStatus(cls) && !isCanceledStatus(cls) && cls !== "Returned" && cls !== "Refunded" ? d : ""
    };
  }

  // Order-level status from the items/groups on the page
  function summarizeStatus(classes) {
    const list = classes.filter(Boolean);
    if (list.length === 0) return "";
    const uniq = Array.from(new Set(list));
    if (uniq.length === 1) return uniq[0];
    const canceled = list.filter(isCanceledStatus).length;
    const done = list.filter(isDoneStatus).length;
    const live = list.length - canceled;
    const note = canceled > 0 ? " (some items canceled)" : "";
    if (done === live && done > 0) return `${uniq.find(isDoneStatus) || "Delivered"}${note}`;
    if (done > 0) return `Partially delivered${note}`;
    const live1 = Array.from(new Set(list.filter((c) => !isCanceledStatus(c))));
    return `${live1.length === 1 ? live1[0] : "In progress"}${note}`;
  }

  // ==================== CHARGES / ORDER SUMMARY ====================
  // lines: ["Subtotal", "$241.75", "Tax", "$2.13", "Total", "$248.88", ...]
  function parseChargeLines(lines) {
    const out = [];
    const seen = new Set();
    let pending = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (isPureMoney(line)) {
        if (pending) {
          const key = pending.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ label: pending, amount: moneyOfLine(line) });
          }
          pending = null;
        }
        continue;
      }
      if (/[$£€₹¥]\s?\d/.test(line)) continue; // screen-reader duplicates like "Tax $2.13"
      pending = line.replace(/:\s*$/, "").trim();
    }
    return out;
  }

  function chargeKind(label, amount) {
    const l = label.toLowerCase();
    if (/refund/.test(l)) return "refund";
    if (/total before tax|before tax/.test(l)) return "pretax";
    if (/grand total|^total$|order total|^total\b(?!.*(saving|tax|item))/.test(l)) return "total";
    if (/^items?\s*\(|item\(s\) subtotal|items? subtotal/.test(l)) return "itemsSubtotal";
    if (/subtotal/.test(l)) return "subtotal";
    if (/tax|gst|hst|pst|vat/.test(l)) return "tax";
    if (/\btip\b/.test(l)) return "tip";
    if (typeof amount === "number" && amount < 0) return "discount";
    if (/saving|discount|promotion|coupon|buy again|reward|credit|instant|bonus/.test(l)) return "discount";
    if (/fee|shipping|delivery|handling|bag|deposit|crv|surcharge|freight/.test(l)) return "fee";
    if (/gift card|payment|charge history/.test(l)) return "ignore";
    return "other";
  }

  function summarizeCharges(charges) {
    const res = {
      itemsSubtotal: null,
      subtotal: null,
      discount: null,
      fees: null,
      feeBreakdown: "",
      tip: null,
      tax: null,
      orderTotal: null,
      refund: null,
      chargesText: ""
    };
    const fees = [];
    const discounts = [];
    const taxes = [];
    const refunds = [];
    for (const c of charges) {
      const kind = chargeKind(c.label, c.amount);
      if (kind === "ignore") continue;
      if (kind === "total" && res.orderTotal === null) res.orderTotal = c.amount;
      else if (kind === "itemsSubtotal" && res.itemsSubtotal === null) res.itemsSubtotal = c.amount;
      else if (kind === "subtotal" && res.subtotal === null) res.subtotal = c.amount;
      else if (kind === "tax") taxes.push(c.amount);
      else if (kind === "tip") res.tip = round2((res.tip || 0) + (c.amount || 0));
      else if (kind === "discount") discounts.push(Math.abs(c.amount || 0));
      else if (kind === "refund") refunds.push(Math.abs(c.amount || 0));
      else if (kind === "fee" || kind === "other") {
        fees.push(c.amount);
        if (c.amount) res.feeBreakdown += `${res.feeBreakdown ? "; " : ""}${c.label}: ${c.amount.toFixed(2)}`;
      }
    }
    res.tax = sumOrNull(taxes);
    res.discount = sumOrNull(discounts);
    res.fees = sumOrNull(fees);
    res.refund = sumOrNull(refunds);
    res.chargesText = charges
      .map((c) => `${c.label}: ${typeof c.amount === "number" ? c.amount.toFixed(2) : ""}`)
      .join("; ");
    return res;
  }

  function itemsCheck(items, charges) {
    const live = items.filter((i) => !i.canceled);
    if (live.length === 0) return "";
    const paid = sumOrNull(live.map((i) => i.paidLineTotal));
    const orig = sumOrNull(live.map((i) => i.lineTotal));
    const targets = [charges.subtotal, charges.itemsSubtotal].filter((v) => typeof v === "number");
    if (targets.length === 0 || (paid === null && orig === null)) return "";
    const ok = targets.some(
      (t) => (paid !== null && Math.abs(paid - t) <= 0.02) || (orig !== null && Math.abs(orig - t) <= 0.02)
    );
    return ok ? "OK" : `Items sum ${(paid ?? orig).toFixed(2)} vs subtotal ${targets[0].toFixed(2)}`;
  }

  function finalizeOrder(order, refDate) {
    const items = order.items || [];
    order.totalUnits = round2(items.filter((i) => !i.canceled).reduce((s, i) => s + (Number(i.quantity) || 0), 0));
    order.canceledUnits = round2(items.filter((i) => i.canceled).reduce((s, i) => s + (Number(i.quantity) || 0), 0));
    const delivered = items.map((i) => i.deliveredDate).filter(Boolean).sort();
    const expected = items.map((i) => i.expectedDate).filter(Boolean).sort();
    if (!order.deliveredDate) order.deliveredDate = delivered.length ? delivered[delivered.length - 1] : "";
    if (!order.expectedDate) order.expectedDate = expected.length ? expected[expected.length - 1] : "";
    order.isCanceled = /^canceled$/i.test(order.status || "");
    order.orderType = order.status || "";
    order.extractedAt = (refDate || new Date()).toISOString();
    return order;
  }

  // ==================== AMAZON ====================
  function amazonOrderIdFromUrl(url) {
    const m = String(url || "").match(/orderI[dD]=([A-Z0-9-]+)/);
    return m ? m[1] : "";
  }

  function amazonDetailUrl(orderId, pageUrl) {
    return absolutize(`/your-orders/order-details?orderID=${encodeURIComponent(orderId)}`, pageUrl);
  }

  function amazonListCardAddress(card) {
    const pop = card.querySelector("[id^='a-popover-shippingAddress']");
    if (pop) {
      const lines = textLines(pop);
      if (lines.length) return { recipient: lines[0], address: lines.slice(1).join(", ") };
    }
    const trigger = card.querySelector(".yohtmlc-recipient .a-popover-trigger, [id^='shipToInsertionNode'] a");
    return { recipient: cleanText(trigger), address: "" };
  }

  function extractAmazonListFromDoc(doc, pageUrl, accountLabel, refDate) {
    const orders = [];
    const detailUrls = [];
    const cards = doc.querySelectorAll(".order-card.js-order-card, .order-card, .js-order-card");
    const seenCards = new Set();

    cards.forEach((card) => {
      if (seenCards.has(card) || (card.parentElement && card.parentElement.closest(".order-card"))) return;
      seenCards.add(card);
      const cardText = cleanText(card);
      if (!cardText) return;
      const lines = textLines(card);

      let orderId = "";
      const idEl = card.querySelector(".yohtmlc-order-id span[dir='ltr'], .yohtmlc-order-id bdi");
      if (idEl) orderId = cleanText(idEl);
      if (!orderId) {
        const m = cardText.match(/\b(\d{3}-\d{7}-\d{7}|D\d{2}-\d{7}-\d{7})\b/);
        if (m) orderId = m[1];
      }

      const labelValue = (re) => {
        for (let i = 0; i < lines.length - 1; i++) if (re.test(lines[i])) return lines[i + 1];
        return "";
      };
      const orderDateText = labelValue(/^order placed$/i);
      const totalText = labelValue(/^total$/i);
      const { amount: orderTotal, currency } = parseMoney(totalText);
      const orderIso = normalizeDate(orderDateText);
      const addr = amazonListCardAddress(card);

      const detailLink = card.querySelector("a[href*='order-details'], a[href*='orderID=']");
      const orderUrl = orderId ? amazonDetailUrl(orderId, pageUrl) : detailLink ? absolutize(detailLink.getAttribute("href"), pageUrl) : pageUrl;
      const invoiceLink = card.querySelector("a[href*='invoice'], a[href*='print.html']");

      // Walk the card in document order: shipment status headers, then the item boxes below them.
      const items = [];
      const statuses = [];
      let currentStatus = "";
      const ITEM_SEL = ".item-box, .yohtmlc-item, .a-carousel-card";
      const nodes = card.querySelectorAll(
        `.delivery-box__primary-text, .yohtmlc-shipment-status-primaryText, ${ITEM_SEL}`
      );
      nodes.forEach((n) => {
        if (n.matches(".delivery-box__primary-text, .yohtmlc-shipment-status-primaryText")) {
          currentStatus = cleanText(n);
          statuses.push(currentStatus);
          return;
        }
        if (n.parentElement && n.parentElement.closest(ITEM_SEL)) return; // nested match, already handled
        const titleLink = Array.from(n.querySelectorAll("a[href*='/dp/'], a[href*='/gp/product/']")).find((a) => cleanText(a));
        const title = cleanText(n.querySelector(".yohtmlc-product-title")) || cleanText(titleLink);
        if (!title) return;
        const href = titleLink ? titleLink.getAttribute("href") || "" : "";
        const itemUrl = href ? absolutize(href, pageUrl) : "";
        const qtyEl = n.querySelector(".product-image__qty, .item-view-qty");
        const quantity = qtyEl ? parseInt(cleanText(qtyEl), 10) || 1 : 1;
        const priceEl = n.querySelector(".a-color-price, .yohtmlc-item-price");
        const unitPrice = priceEl ? parseMoney(cleanText(priceEl)).amount : null;
        const cls = classifyStatus(currentStatus);
        const imgEl = n.querySelector("img");
        items.push({
          itemNumber: extractItemNumberFromUrl(itemUrl),
          title,
          quantity,
          unitPrice,
          lineTotal: unitPrice !== null ? round2(unitPrice * quantity) : null,
          paidUnitPrice: isCanceledStatus(cls) ? 0 : unitPrice,
          paidLineTotal: isCanceledStatus(cls) ? 0 : unitPrice !== null ? round2(unitPrice * quantity) : null,
          status: cls,
          statusText: currentStatus,
          ...itemDates(currentStatus, cls, refDate, orderIso),
          canceled: isCanceledStatus(cls),
          fulfillment: "Shipping",
          seller: "",
          category: "",
          url: itemUrl,
          image: imgEl ? absolutize(imgEl.getAttribute("src") || "", pageUrl) : ""
        });
      });

      if (!orderId && items.length === 0 && orderTotal === null) return;
      const uniqStatuses = Array.from(new Set(statuses));
      const order = {
        store: "Amazon",
        accountLabel,
        orderId: orderId || `AMZ-${orders.length + 1}`,
        orderDate: orderIso || orderDateText,
        orderDateText,
        status: summarizeStatus(items.length ? items.map((i) => i.status) : uniqStatuses.map(classifyStatus)),
        statusText: uniqStatuses.join(" | "),
        deliveredDate: "",
        expectedDate: "",
        fulfillment: "Shipping",
        itemsComplete: false,
        itemsSubtotal: null,
        subtotal: null,
        discount: null,
        fees: null,
        feeBreakdown: "",
        tip: null,
        tax: null,
        orderTotal,
        refund: null,
        chargesText: "",
        itemsCheck: "",
        currency,
        paymentMethod: "",
        recipient: addr.recipient,
        shippingAddress: [addr.recipient, addr.address].filter(Boolean).join(", "),
        pickupLocation: "",
        orderUrl,
        invoiceUrl: invoiceLink ? absolutize(invoiceLink.getAttribute("href"), pageUrl) : "",
        detailsFetched: false,
        items
      };
      orders.push(finalizeOrder(order, refDate));
      if (orderId) detailUrls.push({ store: "Amazon", orderId, detailUrl: orderUrl });
    });

    const nextEl = doc.querySelector("ul.a-pagination li.a-last:not(.a-disabled) a");
    const nextUrl = nextEl ? absolutize(nextEl.getAttribute("href"), pageUrl) : null;
    return { orders, nextUrl, detailUrls };
  }

  function amazonLabeledBlock(doc, labelRe, stopRe) {
    // Finds a leaf whose text matches labelRe and returns the text lines of its section.
    const leaves = Array.from(doc.querySelectorAll("h1,h2,h3,h4,h5,h6,span,div,label")).filter(
      (e) => e.children.length === 0 && labelRe.test(cleanText(e))
    );
    for (const leaf of leaves) {
      let box = leaf.parentElement;
      for (let i = 0; i < 4 && box; i++) {
        const lines = textLines(box);
        if (lines.length > 1) {
          const idx = lines.findIndex((l) => labelRe.test(l));
          const rest = lines.slice(idx + 1);
          const stop = rest.findIndex((l) => stopRe && stopRe.test(l));
          return stop === -1 ? rest : rest.slice(0, stop);
        }
        box = box.parentElement;
      }
    }
    return [];
  }

  function extractAmazonDetailDoc(doc, pageUrl, accountLabel, refDate) {
    const q = (sel) => doc.querySelector(sel);
    let orderId = cleanText(q("[data-component='orderId']")) || amazonOrderIdFromUrl(pageUrl);
    if (!orderId) {
      const m = cleanText(doc.body).match(/Order\s*#\s*(\d{3}-\d{7}-\d{7})/);
      if (m) orderId = m[1];
    }
    if (!orderId) return null;

    let orderDateText = cleanText(q("[data-component='orderDate']"));
    if (!orderDateText) {
      const m = cleanText(q("#orderDetails, [data-component='orderCard']") || doc.body).match(
        /(?:Order placed|Ordered on)\s*([A-Za-z]+\s+\d{1,2},\s+\d{4}|\d{1,2}\s+[A-Za-z]+\s+\d{4})/i
      );
      if (m) orderDateText = m[1];
    }
    const orderIso = normalizeDate(orderDateText);

    // Ship to
    let recipient = "";
    let shippingAddress = "";
    const addrEl = q("[data-component='shippingAddress']");
    if (addrEl) {
      const lines = textLines(addrEl).filter((l) => !/^ship to$/i.test(l));
      recipient = lines[0] || "";
      shippingAddress = lines.join(", ");
    }

    // Payment method
    const payLines = amazonLabeledBlock(doc, /^payment methods?$/i, /^(view related transactions|order summary|ship to)$/i);
    const paymentMethod = Array.from(new Set(payLines)).join(" | ");

    // Order summary / charges
    const summaryEl = q("[data-component='chargeSummary'], [data-component='orderSummary'], #od-subtotals");
    const charges = parseChargeLines(textLines(summaryEl).filter((l) => !/^order summary$/i.test(l)));
    const sum = summarizeCharges(charges);
    if (sum.subtotal === null && sum.itemsSubtotal !== null) sum.subtotal = sum.itemsSubtotal;

    const pageText = cleanText(doc.body);
    const orderCanceled = /this order (has been|was) cancell?ed|order cancell?ed/i.test(
      cleanText(q("[data-component='alerts']")) + " " + cleanText(q("[data-component='cancelled']"))
    );

    // Items, grouped by shipment
    const items = [];
    doc.querySelectorAll("[data-component='purchasedItems']").forEach((block) => {
      const shipBox = block.closest("[data-component='shipmentsLeftGrid'], [data-component='shipments'] > *");
      const inCanceled = !!block.closest("[data-component='cancelled']");
      let statusText = "";
      if (shipBox) {
        const statusBox = shipBox.querySelector("[data-component='shipmentStatus']");
        const primary = statusBox
          ? statusBox.querySelector(".od-status-message, h4, h3") || statusBox
          : null;
        statusText = cleanText(primary);
      }
      if (inCanceled && !/cancel/i.test(statusText)) statusText = statusText ? `Cancelled (${statusText})` : "Cancelled";
      if (!statusText && orderCanceled) statusText = "Cancelled";
      const cls = classifyStatus(statusText);
      const dates = itemDates(statusText, cls, refDate, orderIso);

      const lefts = block.querySelectorAll("[data-component='purchasedItemsLeftGrid']");
      const rights = block.querySelectorAll("[data-component='purchasedItemsRightGrid']");
      rights.forEach((right, idx) => {
        const left = lefts[idx] || right.parentElement;
        const titleBox = right.querySelector("[data-component='itemTitle']");
        const titleLink = titleBox ? titleBox.querySelector("a[href]") : null;
        const title = cleanText(titleLink) || cleanText(titleBox);
        if (!title) return;
        const href = titleLink ? titleLink.getAttribute("href") || "" : "";
        const itemUrl = href ? absolutize(href, pageUrl) : "";

        let quantity = 1;
        const qtyText = cleanText(right.querySelector("[data-component='quantity']"));
        const qm = qtyText.match(/(\d+)/);
        if (qm) quantity = parseInt(qm[1], 10) || 1;
        else if (left) {
          const badge = Array.from(left.querySelectorAll("[data-component='itemImage'] span, .od-item-view-qty, .product-image__qty")).find(
            (s) => /^\d+$/.test(cleanText(s))
          );
          if (badge) quantity = parseInt(cleanText(badge), 10) || 1;
        }

        const priceBox = right.querySelector("[data-component='unitPrice']");
        const priceEl = priceBox ? priceBox.querySelector(".a-offscreen") || priceBox : null;
        const unitPrice = parseMoney(cleanText(priceEl)).amount;
        const lineTotal = unitPrice !== null ? round2(unitPrice * quantity) : null;
        const sellerText = cleanText(right.querySelector("[data-component='orderedMerchant']")).replace(/^sold by:\s*/i, "");
        const imgEl = left ? left.querySelector("img") : null;
        const canceled = isCanceledStatus(cls);

        items.push({
          itemNumber: extractItemNumberFromUrl(itemUrl),
          title,
          quantity,
          unitPrice,
          lineTotal,
          paidUnitPrice: canceled ? 0 : unitPrice,
          paidLineTotal: canceled ? 0 : lineTotal,
          status: cls,
          statusText,
          ...dates,
          canceled,
          fulfillment: "Shipping",
          seller: sellerText,
          category: "",
          url: itemUrl,
          image: imgEl ? absolutize(imgEl.getAttribute("src") || "", pageUrl) : ""
        });
      });
    });

    const statusTexts = Array.from(new Set(items.map((i) => i.statusText).filter(Boolean)));
    let status = summarizeStatus(items.map((i) => i.status));
    if (orderCanceled && (!status || items.every((i) => i.canceled))) status = "Canceled";
    if (!status && /cancell?ed/i.test(pageText) && items.length === 0) status = "Canceled";

    const order = {
      store: "Amazon",
      accountLabel,
      orderId,
      orderDate: orderIso || orderDateText,
      orderDateText,
      status,
      statusText: statusTexts.join(" | "),
      deliveredDate: "",
      expectedDate: "",
      fulfillment: "Shipping",
      itemsComplete: true,
      itemsSubtotal: sum.itemsSubtotal,
      subtotal: sum.subtotal,
      discount: sum.discount,
      fees: sum.fees,
      feeBreakdown: sum.feeBreakdown,
      tip: sum.tip,
      tax: sum.tax,
      orderTotal: sum.orderTotal,
      refund: sum.refund,
      chargesText: sum.chargesText,
      itemsCheck: itemsCheck(items, sum),
      currency: "USD",
      paymentMethod,
      recipient,
      shippingAddress,
      pickupLocation: "",
      orderUrl: amazonDetailUrl(orderId, pageUrl),
      invoiceUrl: absolutize(`/gp/css/summary/print.html?orderID=${encodeURIComponent(orderId)}`, pageUrl),
      detailsFetched: true,
      items
    };
    return finalizeOrder(order, refDate);
  }

  function amazonDetailReady(doc) {
    const summary = doc.querySelector("[data-component='chargeSummary'], [data-component='orderSummary'], #od-subtotals");
    if (!summary) return false;
    const sum = summarizeCharges(parseChargeLines(textLines(summary)));
    if (sum.orderTotal === null) return false;
    return doc.querySelectorAll("[data-component='itemTitle']").length > 0 || /cancel/i.test(cleanText(doc.body));
  }

  // ==================== WALMART + SAM'S CLUB (same web platform) ====================
  const GLASS_PRINT_SEL = "[data-testid='print-invoice-layout']";

  function glassStoreLabel(store) {
    return store === "samsclub" ? "Sam's Club" : "Walmart";
  }

  function glassDetailUrl(store, orderId, pageUrl) {
    const host = new URL(pageUrl).hostname;
    const isCa = host.endsWith(".ca") && store === "samsclub";
    return `https://${host}${isCa ? "/en" : ""}/orders/${orderId}`;
  }

  function glassFulfillment(captionText) {
    const t = captionText.toLowerCase();
    if (t.includes("pickup")) return "Pickup";
    if (t.includes("shipping")) return "Shipping";
    if (t.includes("delivery")) return "Delivery";
    return captionText;
  }

  function isStatusHeading(text) {
    return !!text && !/payment method|address|instruction|how can we help|how was|more from this order|need help|account|settings/i.test(text);
  }

  // Line price of a Walmart/Sam's item tile. Ignores the struck-through "Was" price.
  function glassPaidPrice(el) {
    if (!el) return null;
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".strike, s, del").forEach((x) => x.remove());
    Array.from(clone.querySelectorAll("span, div")).forEach((x) => {
      if (/^(was|list price|original)\b/i.test(cleanText(x)) && x.children.length === 0) x.remove();
    });
    const txt = cleanText(clone);
    const dec = txt.match(/\$\s*([\d,]+\.\d{2})/);
    if (dec) return parseFloat(dec[1].replace(/,/g, ""));
    // Sam's Club splits the price: "$" "175" "84"
    const parts = Array.from(clone.querySelectorAll("span"))
      .filter((s) => s.children.length === 0)
      .map((s) => cleanText(s))
      .filter(Boolean);
    const i = parts.indexOf("$");
    if (i !== -1 && /^[\d,]+$/.test(parts[i + 1] || "") && /^\d{2}$/.test(parts[i + 2] || "")) {
      return parseFloat(`${parts[i + 1].replace(/,/g, "")}.${parts[i + 2]}`);
    }
    return parseMoney(txt).amount;
  }

  function glassPrintLabels(doc) {
    // Print invoice lists every line with its state ("Unavailable", "1 substituted", "52 shopped")
    const map = new Map();
    const layout = doc.querySelector(GLASS_PRINT_SEL);
    if (!layout) return map;
    const lines = textLines(layout);
    let buf = [];
    for (const line of lines) {
      if (/^qty\b/i.test(line)) {
        if (buf.length) map.set(buf[0], buf.slice(1).join(" "));
        buf = [];
      } else if (isPureMoney(line)) {
        buf = [];
      } else {
        buf.push(line);
      }
    }
    return map;
  }

  function glassSummaryCharges(doc) {
    const candidates = Array.from(doc.querySelectorAll(".bill-order-payment-spacing")).filter(
      (e) => !e.closest(GLASS_PRINT_SEL)
    );
    for (const c of candidates) {
      const charges = parseChargeLines(textLines(c));
      if (charges.some((x) => chargeKind(x.label, x.amount) === "total")) return charges;
    }
    const print = doc.querySelector(GLASS_PRINT_SEL);
    if (print) {
      const lines = textLines(print);
      const start = lines.findIndex((l) => /^subtotal$/i.test(l));
      if (start !== -1) {
        const charges = parseChargeLines(lines.slice(start));
        if (charges.length) return charges;
      }
    }
    return [];
  }

  function glassPayment(doc) {
    const section = doc.querySelector("[data-testid='payment-methods']");
    if (!section) return "";
    const found = [];
    Array.from(section.querySelectorAll("span, div"))
      .filter((e) => e.children.length === 0 && /ending in\s*\d+/i.test(cleanText(e)))
      .forEach((e) => {
        let box = e.parentElement;
        let brand = "";
        let amount = "";
        for (let i = 0; i < 4 && box; i++) {
          const img = box.querySelector("img[alt]");
          if (!brand && img) brand = (img.getAttribute("alt") || "").trim();
          if (!amount) {
            const money = Array.from(box.querySelectorAll("div, span")).find(
              (x) => x.children.length === 0 && PURE_MONEY_RE.test(cleanText(x))
            );
            if (money) amount = cleanText(money);
          }
          if (brand && amount) break;
          box = box.parentElement;
        }
        const s = `${brand ? brand + " " : ""}${cleanText(e)}${amount ? ` (${amount})` : ""}`;
        if (!found.includes(s)) found.push(s);
      });
    if (found.length === 0) {
      const lines = textLines(section).filter((l) => !/^payment method/i.test(l) && !/temporary hold|statement/i.test(l));
      return Array.from(new Set(lines)).join(" ");
    }
    return found.join(" | ");
  }

  function glassAddresses(doc) {
    const root = doc.querySelector("[data-testid='maincontent'], main") || doc.body;
    const lines = textLines(root, GLASS_PRINT_SEL);
    const labelRe = /^(delivery address|shipping address|address|store location|pickup location)$/i;
    const stopRe = /^(delivery instructions|pickup instructions|pickup person|payment method|seller|reorder all|we.?ll leave|delivery|curbside pickup|start a return)/i;
    let delivery = null;
    let pickup = null;
    for (let i = 0; i < lines.length; i++) {
      if (!labelRe.test(lines[i])) continue;
      const block = [];
      for (let j = i + 1; j < lines.length && block.length < 3; j++) {
        if (labelRe.test(lines[j]) || stopRe.test(lines[j])) break;
        block.push(lines[j]);
      }
      if (block.length === 0) continue;
      if (/store|pickup/i.test(lines[i])) {
        if (!pickup) pickup = block;
      } else if (!delivery) {
        delivery = block;
      }
    }
    return {
      recipient: delivery ? delivery[0] : "",
      shippingAddress: delivery ? delivery.join(", ") : "",
      pickupLocation: pickup ? pickup.join(", ") : ""
    };
  }

  function glassOrderDate(doc) {
    const h = doc.querySelector(".print-bill-date");
    if (h && normalizeDate(cleanText(h))) return cleanText(h);
    const root = doc.querySelector("[data-testid='maincontent'], main") || doc.body;
    for (const line of textLines(root)) {
      const m = line.match(/^([A-Za-z]{3,9}\.?\s+\d{1,2},\s+\d{4})(\s+order)?$/i);
      if (m) return m[1];
    }
    const m = cleanText(doc.body).match(/([A-Za-z]{3,9}\.?\s+\d{1,2},\s+\d{4})\s+order/i);
    return m ? m[1] : "";
  }

  function extractGlassDetailDoc(store, doc, pageUrl, accountLabel, refDate) {
    const storeLabel = glassStoreLabel(store);
    let orderId = "";
    const urlM = pageUrl.match(/\/orders\/(\d+)/);
    if (urlM) orderId = urlM[1];
    if (!orderId) {
      const idTxt = cleanText(doc.querySelector(".print-bill-bar-id, [data-testid='digital-invoice']"));
      const m = idTxt.replace(/-/g, "").match(/(\d{10,})/);
      if (m) orderId = m[1];
    }

    const orderDateText = glassOrderDate(doc);
    const orderIso = normalizeDate(orderDateText);
    const printLabels = glassPrintLabels(doc);

    // Walk the page in document order: group caption -> status heading -> section label -> item tiles
    const root = doc.querySelector("[data-testid='maincontent'], main") || doc.body;
    const groups = [];
    const items = [];
    let group = null;
    let section = "";
    const all = root.querySelectorAll("*");
    for (const el of all) {
      if (el.closest(GLASS_PRINT_SEL)) continue;
      if (el.id && el.id.startsWith("caption-")) {
        group = { caption: cleanText(el), status: "", seller: "" };
        groups.push(group);
        section = "";
        continue;
      }
      if (el.tagName === "H2" && group && !group.status) {
        const t = cleanText(el);
        if (isStatusHeading(t)) group.status = t;
        continue;
      }
      const testid = el.getAttribute("data-testid") || "";
      if (testid === "seller-name-link" && group && !group.seller) {
        group.seller = cleanText(el);
        continue;
      }
      if (testid === "category-label") {
        section = cleanText(el);
        continue;
      }
      if (el.children.length === 0) {
        const t = cleanText(el);
        if (/^\d+\s+(unavailable|canceled|cancelled|out of stock|refunded|returned|not available)\b/i.test(t) ||
            /^(unavailable|canceled|cancelled|out of stock) items?$/i.test(t)) {
          section = t;
        }
        continue;
      }
      if (testid !== "itemtile-stack") continue;

      const tile = el;
      const titleEl = tile.querySelector("[data-testid='productName'], .print-item-title a");
      const title = cleanText(titleEl);
      if (!title) continue;
      const linkEl = tile.querySelector("a[href*='/ip/']");
      const itemUrl = linkEl ? absolutize(linkEl.getAttribute("href"), pageUrl) : "";
      const imgEl = tile.querySelector("img[data-testid='productTileImage'], img");
      let image = imgEl ? imgEl.getAttribute("src") || "" : "";
      if (image.includes("?")) image = image.split("?")[0];

      const qtyM = cleanText(tile.querySelector(".bill-item-quantity")).match(/([\d.]+)/);
      const quantity = qtyM ? parseFloat(qtyM[1]) || 1 : 1;
      const lineEl = tile.querySelector("[data-testid='line-price']");
      const paidLine = glassPaidPrice(lineEl);
      const wasEl = tile.querySelector(".strike");
      const wasLine = wasEl ? parseMoney(cleanText(wasEl)).amount : null;
      const eachM = cleanText(tile.querySelector("[data-testid='item-price']")).match(/\$\s*([\d,]+\.\d{2})/);
      const eachPaid = eachM ? parseFloat(eachM[1].replace(/,/g, "")) : null;

      let printLabel = printLabels.get(title);
      if (printLabel === undefined) {
        for (const [k, v] of printLabels) {
          if (k.startsWith(title.slice(0, 60)) || title.startsWith(k.slice(0, 60))) {
            printLabel = v;
            break;
          }
        }
      }
      const hiddenLabel = cleanText(tile.querySelector(".dn"));
      const groupStatus = group ? group.status : "";
      const itemLabel = [printLabel, section, hiddenLabel].find((x) => x && /unavailable|cancel|out of stock|refund|return|substitut/i.test(x)) || "";
      const labelCls = itemLabel ? classifyStatus(itemLabel) : "";
      const groupCls = classifyStatus(groupStatus);
      const canceled = isCanceledStatus(labelCls) || isCanceledStatus(groupCls);
      let cls = canceled ? "Canceled" : labelCls && labelCls !== "Other" ? labelCls : groupCls;
      if (!canceled && /substitut/i.test(itemLabel)) cls = `${groupCls || "Delivered"} (substituted)`;
      const statusText = canceled && itemLabel ? itemLabel : groupStatus;
      const dates = itemDates(groupStatus, canceled ? "Canceled" : groupCls, refDate, orderIso);

      const origLine = wasLine !== null ? wasLine : paidLine;
      items.push({
        itemNumber: extractItemNumberFromUrl(itemUrl),
        title,
        quantity,
        unitPrice: origLine !== null ? round2(origLine / quantity) : null,
        lineTotal: origLine,
        paidUnitPrice: canceled ? 0 : eachPaid !== null ? eachPaid : paidLine !== null ? round2(paidLine / quantity) : null,
        paidLineTotal: canceled ? 0 : paidLine,
        status: cls,
        statusText,
        ...dates,
        canceled,
        fulfillment: group ? glassFulfillment(group.caption) : "",
        seller: (group && group.seller) || storeLabel,
        category: group ? group.caption : "",
        url: itemUrl,
        image
      });
    }

    const charges = glassSummaryCharges(doc);
    const sum = summarizeCharges(charges);
    const addr = glassAddresses(doc);
    const groupStatuses = groups.map((g) => g.status).filter(Boolean);
    let status = summarizeStatus(items.length ? items.map((i) => i.status.replace(/ \(substituted\)$/, "")) : groupStatuses.map(classifyStatus));

    if (!orderId && items.length === 0 && groups.length === 0) return null;

    const order = {
      store: storeLabel,
      accountLabel,
      orderId: orderId || `${storeLabel.toUpperCase()}-DETAIL`,
      orderDate: orderIso || orderDateText,
      orderDateText,
      status,
      statusText: Array.from(new Set(groupStatuses)).join(" | "),
      deliveredDate: "",
      expectedDate: "",
      fulfillment: Array.from(new Set(groups.map((g) => glassFulfillment(g.caption)))).join(" + "),
      itemsComplete: true,
      itemsSubtotal: sum.itemsSubtotal,
      subtotal: sum.subtotal !== null ? sum.subtotal : sum.itemsSubtotal,
      discount: sum.discount,
      fees: sum.fees,
      feeBreakdown: sum.feeBreakdown,
      tip: sum.tip,
      tax: sum.tax,
      orderTotal: sum.orderTotal,
      refund: sum.refund,
      chargesText: sum.chargesText,
      itemsCheck: itemsCheck(items, sum),
      currency: "USD",
      paymentMethod: glassPayment(doc),
      recipient: addr.recipient,
      shippingAddress: addr.shippingAddress,
      pickupLocation: addr.pickupLocation,
      orderUrl: orderId ? glassDetailUrl(store, orderId, pageUrl) : pageUrl,
      invoiceUrl: orderId ? glassDetailUrl(store, orderId, pageUrl) : pageUrl,
      detailsFetched: true,
      items
    };
    return finalizeOrder(order, refDate);
  }

  function glassDetailReady(doc) {
    const sum = summarizeCharges(glassSummaryCharges(doc));
    if (sum.orderTotal === null) return false;
    const tiles = doc.querySelectorAll("[data-testid='itemtile-stack']").length;
    const canceled = /cancel/i.test(cleanText(doc.querySelector("[data-testid='orderInfoCard']")));
    return tiles > 0 || canceled;
  }

  function extractGlassListFromDoc(store, doc, pageUrl, accountLabel, refDate) {
    const storeLabel = glassStoreLabel(store);
    const orders = [];
    const detailUrls = [];

    const orderCards = Array.from(doc.querySelectorAll("[data-testid^='order-']")).filter((c) =>
      /^order-\d+$/.test(c.getAttribute("data-testid") || "")
    );
    orderCards.forEach((card) => {
      let orderId = "";
      const detailBtn = card.querySelector("[data-automation-id^='view-order-details-link-']");
      if (detailBtn) {
        const m = (detailBtn.getAttribute("data-automation-id") || "").match(/view-order-details-link-(\d+)/);
        if (m) orderId = m[1];
      }
      if (!orderId) {
        const link = card.querySelector("a[href*='/orders/']");
        const m = link ? (link.getAttribute("href") || "").match(/\/orders\/(\d+)/) : null;
        if (m) orderId = m[1];
      }
      if (!orderId) {
        const cap = card.querySelector("[id^='caption-']");
        const m = cap ? cap.id.match(/caption-(\d+)/) : null;
        if (m) orderId = m[1];
      }

      const totalMatch = cleanText(card).match(/Order total\s*(\$\s*[\d,]+\.\d{2})/i);
      const { amount: orderTotal, currency } = parseMoney(totalMatch ? totalMatch[1] : "");

      const groupEls = Array.from(card.querySelectorAll("[data-testid^='orderGroup-']"));
      const groupRoots = groupEls.length ? groupEls : [card];
      const items = [];
      const groupStatuses = [];
      const fulfillments = [];
      groupRoots.forEach((g) => {
        const caption = cleanText(g.querySelector("[id^='caption-']"));
        const statusText = cleanText(g.querySelector("h2"));
        if (statusText) groupStatuses.push(statusText);
        if (caption) fulfillments.push(glassFulfillment(caption));
        const cls = classifyStatus(statusText);
        g.querySelectorAll("[data-testid='collapsedItemList'] li").forEach((li) => {
          const img = li.querySelector("img[alt]");
          if (!img) return;
          const alt = (img.getAttribute("alt") || "").trim();
          const title = alt.replace(/,\s*quantity\s*\d+$/i, "").trim();
          if (!title) return;
          const badge = li.querySelector("[data-testid='badge-section']");
          const qtyFromAlt = alt.match(/quantity\s*(\d+)/i);
          const quantity = badge ? parseInt(cleanText(badge), 10) || 1 : qtyFromAlt ? parseInt(qtyFromAlt[1], 10) || 1 : 1;
          let src = img.getAttribute("src") || "";
          if (src.includes("?")) src = src.split("?")[0];
          items.push({
            itemNumber: "",
            title,
            quantity,
            unitPrice: null,
            lineTotal: null,
            paidUnitPrice: null,
            paidLineTotal: null,
            status: cls,
            statusText,
            ...itemDates(statusText, cls, refDate, ""),
            canceled: isCanceledStatus(cls),
            fulfillment: glassFulfillment(caption),
            seller: cleanText(g.querySelector("[data-testid='seller-name-link']")) || storeLabel,
            category: caption,
            url: "",
            image: src
          });
        });
      });
      const hiddenMore = Array.from(card.querySelectorAll("[data-testid='collapsedItemList'] li"))
        .map((li) => cleanText(li))
        .some((t) => /^\+\d+$/.test(t));

      const detailUrl = orderId ? glassDetailUrl(store, orderId, pageUrl) : "";
      if (detailUrl) detailUrls.push({ store: storeLabel, orderId, detailUrl });

      if (!orderId && orderTotal === null && items.length === 0) return;
      const order = {
        store: storeLabel,
        accountLabel,
        orderId: orderId || `${storeLabel.toUpperCase()}-${orders.length + 1}`,
        orderDate: "",
        orderDateText: "",
        status: summarizeStatus(groupStatuses.map(classifyStatus)),
        statusText: groupStatuses.join(" | "),
        deliveredDate: "",
        expectedDate: "",
        fulfillment: Array.from(new Set(fulfillments)).join(" + "),
        itemsComplete: !hiddenMore,
        itemsSubtotal: null,
        subtotal: null,
        discount: null,
        fees: null,
        feeBreakdown: "",
        tip: null,
        tax: null,
        orderTotal,
        refund: null,
        chargesText: "",
        itemsCheck: "",
        currency,
        paymentMethod: "",
        recipient: "",
        shippingAddress: "",
        pickupLocation: "",
        orderUrl: detailUrl || pageUrl,
        invoiceUrl: detailUrl || "",
        detailsFetched: false,
        items
      };
      orders.push(finalizeOrder(order, refDate));
    });

    return { orders, detailUrls, nextUrl: null };
  }

  // ==================== DISPATCH ====================
  function isDetailPage(store, pageUrl) {
    if (store === "amazon") return /order-details|orderID=/.test(pageUrl) && !/\/(your-orders\/orders|order-history)/.test(pageUrl);
    return /\/orders\/\d+/.test(pageUrl);
  }

  function extractDetailFromDoc(store, doc, pageUrl, accountLabel, refDate) {
    if (store === "amazon") return extractAmazonDetailDoc(doc, pageUrl, accountLabel, refDate);
    return extractGlassDetailDoc(store, doc, pageUrl, accountLabel, refDate);
  }

  function extractFromDoc(store, doc, pageUrl, accountLabel, refDate) {
    if (isDetailPage(store, pageUrl)) {
      const detail = extractDetailFromDoc(store, doc, pageUrl, accountLabel, refDate);
      return { orders: detail ? [detail] : [], nextUrl: null, detailUrls: [] };
    }
    if (store === "amazon") return extractAmazonListFromDoc(doc, pageUrl, accountLabel, refDate);
    return extractGlassListFromDoc(store, doc, pageUrl, accountLabel, refDate);
  }

  // Called by the background worker on a rendered order page.
  function extractDetailNow(accountLabel) {
    const store = detectStore(window.location.hostname);
    if (isBotChallenge(document)) return { challenge: true };
    if (/\/ap\/signin|\/account\/login|\/login\b/.test(window.location.pathname)) return { signin: true };
    const ready = store === "amazon" ? amazonDetailReady(document) : glassDetailReady(document);
    if (!ready) return { ready: false };
    const order = extractDetailFromDoc(store, document, window.location.href, accountLabel, new Date());
    if (!order) return { ready: false };
    const signature = [order.orderId, order.orderTotal, order.tax, order.items.length, order.totalUnits, order.fees].join("|");
    return { ready: true, order, signature, url: window.location.href };
  }

  function stop() {
    abortRequested = true;
  }

  // Walmart / Sam's Club order list pages use a client-side "Next page" button.
  async function glassNextPage() {
    const btn = document.querySelector("button[data-automation-id='next-pages-button'], button[aria-label='Next page']");
    if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true") return false;
    const firstCard = () => {
      const c = document.querySelector("[data-testid='order-0'] [data-automation-id^='view-order-details-link-']");
      return c ? c.getAttribute("data-automation-id") : cleanText(document.querySelector("[data-testid='order-0']")).slice(0, 80);
    };
    const before = firstCard();
    btn.click();
    const start = Date.now();
    while (Date.now() - start < 15000 && !abortRequested) {
      await sleep(500);
      const now = firstCard();
      if (now && now !== before) {
        await sleep(800);
        return true;
      }
    }
    return false;
  }

  async function extract(options = {}) {
    abortRequested = false;
    const store = detectStore(window.location.hostname);
    if (store === "unknown") {
      return { store, orders: [], pagesScanned: 0, error: "Unsupported site" };
    }

    if (isBotChallenge(document)) {
      return {
        store,
        orders: [],
        pagesScanned: 0,
        challengeDetected: true,
        error: "Verification page detected in tab. Please complete it in the browser and try again."
      };
    }

    const autoPaginate = Boolean(options.autoPaginate);
    const maxPages = Math.min(Math.max(Number(options.maxPages) || 1, 1), 50);
    const accountLabel = String(options.accountLabel || "Personal").trim() || "Personal";
    const refDate = new Date();

    const allOrders = [];
    const allDetailUrls = [];
    const seenOrderKeys = new Set();
    let pagesScanned = 0;
    let challengeDetected = false;

    const addResult = (res) => {
      for (const o of res.orders) {
        const key = `${o.store}::${o.orderId}`;
        if (!seenOrderKeys.has(key)) {
          seenOrderKeys.add(key);
          allOrders.push(o);
        }
      }
      for (const d of res.detailUrls || []) {
        if (!allDetailUrls.some((x) => x.store === d.store && x.orderId === d.orderId)) allDetailUrls.push(d);
      }
    };

    const first = extractFromDoc(store, document, window.location.href, accountLabel, refDate);
    addResult(first);
    pagesScanned = 1;
    const onDetail = isDetailPage(store, window.location.href);

    if (autoPaginate && !onDetail && store === "amazon") {
      let nextUrl = first.nextUrl;
      while (nextUrl && pagesScanned < maxPages && !abortRequested) {
        await politeDelay(1400, 2600);
        if (abortRequested) break;
        try {
          const res = await fetch(nextUrl, { credentials: "include" });
          if (res.status === 403 || res.status === 429 || res.status === 503) {
            challengeDetected = true;
            break;
          }
          if (!res.ok) break;
          const html = await res.text();
          if (isBotChallenge(html)) {
            challengeDetected = true;
            break;
          }
          const doc = new DOMParser().parseFromString(html, "text/html");
          const pageRes = extractFromDoc(store, doc, nextUrl, accountLabel, refDate);
          pagesScanned++;
          if (pageRes.orders.length === 0) break;
          addResult(pageRes);
          nextUrl = pageRes.nextUrl && pageRes.nextUrl !== nextUrl ? pageRes.nextUrl : null;
        } catch {
          break;
        }
      }
    } else if (autoPaginate && !onDetail && (store === "walmart" || store === "samsclub")) {
      while (pagesScanned < maxPages && !abortRequested) {
        await politeDelay(1200, 2200);
        if (abortRequested) break;
        const moved = await glassNextPage();
        if (!moved) break;
        if (isBotChallenge(document)) {
          challengeDetected = true;
          break;
        }
        const pageRes = extractFromDoc(store, document, window.location.href, accountLabel, refDate);
        pagesScanned++;
        if (pageRes.orders.length === 0) break;
        addResult(pageRes);
      }
    }

    return {
      store,
      pagesScanned,
      detailUrls: options.fetchDetails === false ? [] : allDetailUrls,
      challengeDetected,
      stoppedEarly: abortRequested,
      orders: allOrders,
      extractedAt: refDate.toISOString()
    };
  }

  window.__openOrderExporter = {
    detectStore,
    extract,
    extractDetailNow,
    stop,
    _testHelpers: {
      extractFromDoc,
      extractDetailFromDoc,
      extractAmazonListFromDoc,
      extractAmazonDetailDoc,
      extractGlassListFromDoc,
      extractGlassDetailDoc,
      amazonDetailReady,
      glassDetailReady,
      resolveStatusDate,
      normalizeDate,
      classifyStatus
    }
  };
})();
