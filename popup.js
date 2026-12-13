/* Made by Basit · © Basit */
/*! Open Order Exporter | Author: Basit | (c) 2026 Basit */
(() => {
  const ORDERS_KEY = "open_order_exporter_orders_v2";
  const HISTORY_KEY = "open_order_exporter_history_v1";
  const SETTINGS_KEY = "open_order_exporter_settings_v1";
  const JOB_KEY = "open_order_exporter_job_v1";

  let allOrders = [];
  let exportHistory = [];
  let settings = { accountLabel: "Personal", monthlyBudget: 0 };
  let activeTabId = null;

  const storeBadge = document.getElementById("store-badge");
  const extractBtn = document.getElementById("extract-btn");
  const stopBtn = document.getElementById("stop-btn");
  const clearBtn = document.getElementById("clear-btn");
  const autoPaginateEl = document.getElementById("auto-paginate");
  const maxPagesEl = document.getElementById("max-pages");
  const mergeOrdersEl = document.getElementById("merge-orders");
  const fetchDetailsEl = document.getElementById("fetch-details");
  const statusMsg = document.getElementById("status-msg");
  const resultsSection = document.getElementById("results-section");
  const statOrders = document.getElementById("stat-orders");
  const statItems = document.getElementById("stat-items");
  const statTotal = document.getElementById("stat-total");
  const filterInput = document.getElementById("filter-input");
  const storeFilter = document.getElementById("store-filter");
  const previewList = document.getElementById("preview-list");
  const historyList = document.getElementById("history-list");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const accountLabelInput = document.getElementById("account-label");
  const monthlyBudgetInput = document.getElementById("monthly-budget");
  const saveSettingsBtn = document.getElementById("save-settings-btn");
  const settingsStatus = document.getElementById("settings-status");
  const budgetBar = document.getElementById("budget-bar");
  const budgetPct = document.getElementById("budget-pct");
  const budgetSpent = document.getElementById("budget-spent");
  const budgetLimit = document.getElementById("budget-limit");

  function setStatus(text, type = "") {
    statusMsg.textContent = text;
    statusMsg.className = "status-msg" + (type ? ` ${type}` : "");
  }

  function detectStoreFromUrl(urlStr) {
    try {
      const h = new URL(urlStr).hostname.toLowerCase();
      if (h.includes("samsclub.")) return "Sam's Club";
      if (h.includes("walmart.")) return "Walmart";
      if (h.includes("amazon.")) return "Amazon";
    } catch {}
    return null;
  }

  // Tab switching
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
      const panel = document.getElementById(`tab-${target}`);
      if (panel) panel.classList.remove("hidden");
    });
  });

  function getFilteredOrders() {
    const q = (filterInput.value || "").trim().toLowerCase();
    const sf = storeFilter.value;
    return allOrders.filter((o) => {
      if (sf !== "all" && o.store !== sf) return false;
      if (!q) return true;
      const itemText = (o.items || []).map((i) => i.title).join(" ");
      const hay = `${o.store} ${o.orderId} ${o.orderDate} ${o.status} ${o.accountLabel || ""} ${itemText}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function updateBudgetUI() {
    let spent = 0;
    for (const o of allOrders) {
      if (typeof o.orderTotal === "number" && Number.isFinite(o.orderTotal)) {
        spent += o.orderTotal;
      }
    }
    const limit = Number(settings.monthlyBudget) || 0;
    budgetSpent.textContent = `$${spent.toFixed(2)}`;
    budgetLimit.textContent = `$${limit.toFixed(2)}`;

    if (limit <= 0) {
      budgetPct.textContent = "No limit";
      budgetBar.style.width = "0%";
      budgetBar.className = "progress-fill";
      return;
    }

    const pct = Math.round((spent / limit) * 100);
    budgetPct.textContent = `${pct}%`;
    budgetBar.style.width = `${Math.min(pct, 100)}%`;
    budgetBar.className =
      "progress-fill" + (pct >= 100 ? " danger" : pct >= 75 ? " warn" : "");
  }

  function renderOrders() {
    updateBudgetUI();
    if (allOrders.length === 0) {
      resultsSection.classList.add("hidden");
      return;
    }

    const filtered = getFilteredOrders();
    resultsSection.classList.remove("hidden");
    let itemCount = 0;
    let totalSpend = 0;

    for (const o of filtered) {
      if (Array.isArray(o.items)) {
        for (const it of o.items) if (!it.canceled) itemCount += Number(it.quantity) || 1;
      }
      if (typeof o.orderTotal === "number" && Number.isFinite(o.orderTotal)) {
        totalSpend += o.orderTotal;
      }
    }

    statOrders.textContent = String(filtered.length);
    statItems.textContent = String(itemCount);
    statTotal.textContent = `$${totalSpend.toFixed(2)}`;

    previewList.textContent = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "preview-sub";
      empty.textContent = "No matching orders.";
      previewList.appendChild(empty);
      return;
    }

    for (const o of filtered.slice(0, 60)) {
      const row = document.createElement("div");
      row.className = "preview-item";

      const top = document.createElement("div");
      top.className = "preview-top";

      const left = document.createElement("span");
      left.textContent = `${o.store} • ${o.orderId}`;

      const right = document.createElement("span");
      right.textContent =
        typeof o.orderTotal === "number" ? `$${o.orderTotal.toFixed(2)}` : "-";

      top.appendChild(left);
      top.appendChild(right);

      const sub = document.createElement("div");
      sub.className = "preview-sub";
      const firstItem = o.items && o.items[0] ? o.items[0].title : "Order details";
      const when = o.deliveredDate ? `delivered ${o.deliveredDate}` : o.expectedDate ? `expected ${o.expectedDate}` : "";
      const units = typeof o.totalUnits === "number" ? `${o.totalUnits} units` : "";
      const meta = [o.orderDate || "No date", o.status, when, units, o.detailsFetched ? "" : "list only", firstItem].filter(Boolean).join(" • ");
      sub.textContent = meta;

      row.appendChild(top);
      row.appendChild(sub);
      previewList.appendChild(row);
    }
  }

  function renderHistory() {
    historyList.textContent = "";
    if (exportHistory.length === 0) {
      const p = document.createElement("p");
      p.className = "empty-note";
      p.textContent = "No exports yet.";
      historyList.appendChild(p);
      return;
    }

    for (const h of exportHistory) {
      const item = document.createElement("div");
      item.className = "history-item";

      const top = document.createElement("div");
      top.className = "preview-top";
      const left = document.createElement("span");
      left.textContent = `${h.format.toUpperCase()} • ${h.orderCount} order(s)`;
      const right = document.createElement("span");
      right.textContent = `$${Number(h.totalSpend || 0).toFixed(2)}`;
      top.appendChild(left);
      top.appendChild(right);

      const sub = document.createElement("div");
      sub.className = "preview-sub";
      sub.textContent = `${h.stores.join(", ")} • ${new Date(h.at).toLocaleString()}`;

      item.appendChild(top);
      item.appendChild(sub);
      historyList.appendChild(item);
    }
  }

  const FINAL_STATUS_RE = /^(delivered|picked up|canceled|returned|refunded)/i;

  // A fresh list-page row must not wipe out the full details already saved for that order.
  function mergeOrdersList(existing, incoming) {
    const map = new Map();
    for (const o of existing) {
      map.set(`${o.store}::${o.orderId}`, o);
    }
    for (const o of incoming) {
      const key = `${o.store}::${o.orderId}`;
      const prev = map.get(key);
      if (prev && prev.detailsFetched && !o.detailsFetched) {
        map.set(key, { ...prev, status: o.status || prev.status, statusText: o.statusText || prev.statusText });
      } else {
        map.set(key, o);
      }
    }
    return Array.from(map.values());
  }

  // Order pages to open: skip orders already read in full whose status can no longer change.
  function pickDetailTargets(detailUrls, existing) {
    return detailUrls.filter((d) => {
      const prev = existing.find((o) => o.store === d.store && o.orderId === d.orderId);
      return !(prev && prev.detailsFetched && FINAL_STATUS_RE.test(prev.status || ""));
    });
  }

  async function saveOrders(orders) {
    allOrders = orders;
    await chrome.storage.local.set({ [ORDERS_KEY]: orders });
    renderOrders();
  }

  async function recordHistory(format, orders) {
    const stores = Array.from(new Set(orders.map((o) => o.store)));
    const totalSpend = orders.reduce(
      (sum, o) => sum + (typeof o.orderTotal === "number" ? o.orderTotal : 0),
      0
    );
    exportHistory = [
      { format, orderCount: orders.length, totalSpend, stores, at: new Date().toISOString() },
      ...exportHistory
    ].slice(0, 20);
    await chrome.storage.local.set({ [HISTORY_KEY]: exportHistory });
    renderHistory();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    chrome.downloads.download({ url, filename, saveAs: true }, () => {
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }

  function makeFilename(ext) {
    const date = new Date().toISOString().slice(0, 10);
    return `orders-${date}.${ext}`;
  }

  async function initTabBadge() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabId = tab && tab.id ? tab.id : null;
    const store = tab && tab.url ? detectStoreFromUrl(tab.url) : null;
    if (store) {
      storeBadge.textContent = store;
      storeBadge.className = "badge badge-ok";
      extractBtn.disabled = false;
      setStatus(`Ready on ${store}. Open your Orders page and click Extract.`);
    } else {
      storeBadge.textContent = "Open a store";
      storeBadge.className = "badge badge-muted";
      extractBtn.disabled = true;
      setStatus("Open Sam's Club, Walmart, or Amazon Orders page first.");
    }
  }

  document.querySelectorAll(".store-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      const url = btn.getAttribute("data-url");
      if (url) chrome.tabs.create({ url });
    });
  });

  extractBtn.addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      setStatus("No active tab found.", "error");
      return;
    }
    activeTabId = tab.id;
    let startedBackgroundJob = false;
    extractBtn.disabled = true;
    stopBtn.classList.remove("hidden");
    setStatus("Extracting orders safely (with anti-rate-limit pacing)...");

    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["extractors.js"]
      });

      const autoPaginate = Boolean(autoPaginateEl.checked);
      const fetchDetails = fetchDetailsEl ? Boolean(fetchDetailsEl.checked) : true;
      const maxPages = Math.min(Math.max(Number(maxPagesEl.value) || 5, 1), 50);

      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (opts) => window.__openOrderExporter.extract(opts),
        args: [{ autoPaginate, fetchDetails, maxPages, accountLabel: settings.accountLabel }]
      });

      if (!result || result.error) {
        setStatus((result && result.error) || "Extraction failed.", "error");
      } else if (!result.orders || result.orders.length === 0) {
        setStatus(
          "0 orders found. Make sure you are logged in and on the Order History page.",
          "error"
        );
      } else {
        const targets =
          fetchDetails && Array.isArray(result.detailUrls)
            ? pickDetailTargets(result.detailUrls, mergeOrdersEl.checked ? allOrders : [])
            : [];
        const nextOrders = mergeOrdersEl.checked
          ? mergeOrdersList(allOrders, result.orders)
          : result.orders;
        await saveOrders(nextOrders);
        if (result.challengeDetected) {
          setStatus(
            `Saved ${result.orders.length} order(s) before store verification prompt appeared. Complete verification in tab to continue.`,
            "warn"
          );
        } else if (targets.length > 0) {
          const resp = await chrome.runtime.sendMessage({
            type: "START_DETAIL_JOB",
            orders: targets,
            accountLabel: settings.accountLabel
          });
          if (resp && resp.busy) {
            setStatus("Order pages are already being read. Wait for it to finish or click Stop.", "warn");
          } else {
            startedBackgroundJob = true;
            setStatus(
              `Found ${result.orders.length} order(s) on ${result.pagesScanned} page(s). Now opening ${targets.length} order page(s) one by one for units, unit price, tax, fees and delivery dates. You can close this popup.`
            );
          }
        } else {
          setStatus(
            `Extracted ${result.orders.length} order(s) across ${result.pagesScanned} page(s). Total saved: ${nextOrders.length}.`,
            "success"
          );
        }
      }
    } catch (err) {
      setStatus(`Error: ${err && err.message ? err.message : String(err)}`, "error");
    } finally {
      if (!startedBackgroundJob) {
        extractBtn.disabled = false;
        stopBtn.classList.add("hidden");
      }
    }
  });

  stopBtn.addEventListener("click", async () => {
    try {
      await chrome.runtime.sendMessage({ type: "STOP_DETAIL_JOB" });
    } catch {}
    if (activeTabId) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: activeTabId },
          func: () => window.__openOrderExporter && window.__openOrderExporter.stop()
        });
      } catch {}
    }
    setStatus("Stopping...", "warn");
  });

  clearBtn.addEventListener("click", async () => {
    await saveOrders([]);
    setStatus("Cleared saved orders.");
  });

  clearHistoryBtn.addEventListener("click", async () => {
    exportHistory = [];
    await chrome.storage.local.set({ [HISTORY_KEY]: [] });
    renderHistory();
  });

  saveSettingsBtn.addEventListener("click", async () => {
    settings = {
      accountLabel: (accountLabelInput.value || "Personal").trim() || "Personal",
      monthlyBudget: Math.max(0, Number(monthlyBudgetInput.value) || 0)
    };
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    updateBudgetUI();
    settingsStatus.textContent = "Settings saved.";
    settingsStatus.className = "status-msg success";
    setTimeout(() => {
      settingsStatus.textContent = "";
    }, 2000);
  });

  filterInput.addEventListener("input", renderOrders);
  storeFilter.addEventListener("change", renderOrders);

  document.getElementById("export-xlsx").addEventListener("click", async () => {
    const filtered = getFilteredOrders();
    if (filtered.length === 0) return;
    downloadBlob(window.OpenExporters.toXLSX(filtered), makeFilename("xlsx"));
    await recordHistory("xlsx", filtered);
  });

  document.getElementById("export-csv").addEventListener("click", async () => {
    const filtered = getFilteredOrders();
    if (filtered.length === 0) return;
    downloadBlob(window.OpenExporters.toCSV(filtered), makeFilename("csv"));
    await recordHistory("csv", filtered);
  });

  document.getElementById("export-json").addEventListener("click", async () => {
    const filtered = getFilteredOrders();
    if (filtered.length === 0) return;
    downloadBlob(window.OpenExporters.toJSON(filtered), makeFilename("json"));
    await recordHistory("json", filtered);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[ORDERS_KEY] && Array.isArray(changes[ORDERS_KEY].newValue)) {
      allOrders = changes[ORDERS_KEY].newValue;
      renderOrders();
    }
    if (changes[JOB_KEY] && changes[JOB_KEY].newValue) {
      const job = changes[JOB_KEY].newValue;
      if (job.running) {
        stopBtn.classList.remove("hidden");
        extractBtn.disabled = true;
        setStatus(job.message || "Fetching receipt details...");
      } else {
        stopBtn.classList.add("hidden");
        extractBtn.disabled = false;
        if (job.message) {
          setStatus(job.message, job.challenge ? "warn" : "success");
        }
      }
    }
  });

  (async () => {
    await initTabBadge();
    const stored = await chrome.storage.local.get([ORDERS_KEY, HISTORY_KEY, SETTINGS_KEY, JOB_KEY]);
    if (stored[SETTINGS_KEY]) {
      settings = { ...settings, ...stored[SETTINGS_KEY] };
    }
    accountLabelInput.value = settings.accountLabel || "Personal";
    monthlyBudgetInput.value = settings.monthlyBudget || "";

    if (Array.isArray(stored[HISTORY_KEY])) {
      exportHistory = stored[HISTORY_KEY];
    }
    renderHistory();

    if (Array.isArray(stored[ORDERS_KEY]) && stored[ORDERS_KEY].length > 0) {
      allOrders = stored[ORDERS_KEY];
    }
    renderOrders();

    if (stored[JOB_KEY] && stored[JOB_KEY].running) {
      stopBtn.classList.remove("hidden");
      extractBtn.disabled = true;
      setStatus(stored[JOB_KEY].message || "Fetching receipt details...");
    }
  })();
})();
