/* Made by Basit · © Basit */
try { console.log('%cMade by Basit', 'color:#98a2b3;font-size:10px'); } catch (e) {}
/*! Open Order Exporter | Author: Basit | (c) 2026 Basit */
const ORDERS_KEY = "open_order_exporter_orders_v2";
const JOB_KEY = "open_order_exporter_job_v1";

let stopRequested = false;
let jobRunning = false;

// If the service worker was restarted in the middle of a job, that job is gone.
chrome.storage.local.get(JOB_KEY).then((s) => {
  const job = s[JOB_KEY];
  if (job && job.running && !jobRunning) {
    chrome.storage.local.set({
      [JOB_KEY]: {
        ...job,
        running: false,
        message: `Interrupted after ${job.done || 0} of ${job.total || 0} order page(s). Click Extract again to continue.`,
        updatedAt: Date.now()
      }
    });
  }
});

async function setJobState(patch) {
  const cur = (await chrome.storage.local.get(JOB_KEY))[JOB_KEY] || {};
  const next = { ...cur, ...patch, updatedAt: Date.now() };
  await chrome.storage.local.set({ [JOB_KEY]: next });
  return next;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function normId(s) {
  return String(s || "").replace(/[^0-9A-Za-z]/g, "").toLowerCase();
}

// Waits until the worker tab has really moved to the requested order page and finished loading.
// (Checking only "complete" could catch the PREVIOUS order's page and copy its data.)
async function waitForOrderPage(tabId, orderId, timeoutMs = 20000) {
  const start = Date.now();
  const want = normId(orderId);
  while (!stopRequested && Date.now() - start < timeoutMs) {
    try {
      const t = await chrome.tabs.get(tabId);
      if (t && t.status === "complete" && normId(t.url).includes(want)) return true;
    } catch {
      return false;
    }
    await sleep(400);
  }
  return false;
}

// Polls the rendered page until the order summary (total, tax, fees) and items are on screen,
// and two reads in a row give the same numbers.
async function extractInTab(tabId, orderId, accountLabel, timeoutMs = 25000) {
  const start = Date.now();
  const want = normId(orderId);
  let last = null;
  let lastSig = null;
  while (!stopRequested && Date.now() - start < timeoutMs) {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["extractors.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: (label) =>
          window.__openOrderExporter && window.__openOrderExporter.extractDetailNow
            ? window.__openOrderExporter.extractDetailNow(label)
            : { ready: false },
        args: [accountLabel]
      });
      if (result && result.challenge) return { challenge: true };
      if (result && result.signin) return { signin: true };
      if (result && result.ready && result.order && normId(result.order.orderId) === want) {
        if (lastSig !== null && result.signature === lastSig) return { order: result.order };
        lastSig = result.signature;
        last = result.order;
      }
    } catch {}
    await sleep(700);
  }
  return { order: last };
}

function isEmpty(v) {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

function mergeDetail(listOrder, detail) {
  if (!listOrder) return detail;
  const out = { ...listOrder };
  for (const [k, v] of Object.entries(detail)) {
    if (!isEmpty(v)) out[k] = v;
  }
  out.detailsFetched = true;
  return out;
}

async function saveDetail(target, detail) {
  const stored = (await chrome.storage.local.get(ORDERS_KEY))[ORDERS_KEY] || [];
  const idx = stored.findIndex((o) => o.store === target.store && normId(o.orderId) === normId(target.orderId));
  if (idx === -1) stored.push(detail);
  else stored[idx] = mergeDetail(stored[idx], detail);
  await chrome.storage.local.set({ [ORDERS_KEY]: stored });
}

async function runDetailJob(targets, accountLabel) {
  if (jobRunning) return;
  jobRunning = true;
  stopRequested = false;
  let workerTabId = null;
  let enriched = 0;
  let done = 0;
  const total = targets.length;
  const failed = [];

  await setJobState({
    running: true,
    total,
    done: 0,
    enriched: 0,
    failed: 0,
    challenge: false,
    message: `Opening order page 1 of ${total}...`
  });

  try {
    const tab = await chrome.tabs.create({ url: "about:blank", active: false });
    workerTabId = tab.id;

    for (let pass = 1; pass <= 2 && !stopRequested; pass++) {
      const list = pass === 1 ? targets : failed.splice(0, failed.length);
      for (let i = 0; i < list.length && !stopRequested; i++) {
        const t = list[i];
        await setJobState({
          done,
          message:
            pass === 1
              ? `Reading order ${done + 1} of ${total} (${t.store} ${t.orderId})...`
              : `Retrying ${t.store} ${t.orderId} (${i + 1} of ${list.length})...`
        });

        if (done > 0 || pass > 1) {
          await sleep(1200 + Math.floor(Math.random() * 1200));
          if (stopRequested) break;
        }
        await chrome.tabs.update(workerTabId, { url: t.detailUrl });
        const arrived = await waitForOrderPage(workerTabId, t.orderId, 20000);
        if (stopRequested) break;

        // If the tab never reached the order URL (sign-in / verification redirect), a short check still detects it.
        const res = await extractInTab(workerTabId, t.orderId, accountLabel, arrived ? 25000 : 3000);
        if (res.challenge || res.signin) {
          await setJobState({
            running: false,
            challenge: true,
            done,
            enriched,
            message: res.challenge
              ? `Store verification shown on ${t.store} order ${t.orderId}. Complete it in the opened tab, then click Extract again. Saved ${enriched} order(s).`
              : `${t.store} asked you to sign in. Sign in, then click Extract again. Saved ${enriched} order(s).`
          });
          await chrome.tabs.update(workerTabId, { active: true });
          workerTabId = null; // leave the tab open for the user
          return;
        }

        if (res.order) {
          await saveDetail(t, res.order);
          enriched++;
          if (pass === 1) done++;
        } else if (pass === 1) {
          failed.push(t);
          done++;
        }
        await setJobState({ done, enriched, failed: failed.length });
      }
    }

    const missing = total - enriched;
    await setJobState({
      running: false,
      done: total,
      enriched,
      failed: missing,
      message: stopRequested
        ? `Stopped. Full details saved for ${enriched} of ${total} order(s).`
        : missing > 0
          ? `Done. Full details for ${enriched} of ${total} order(s). ${missing} page(s) did not load — those rows show list data only (column "Details" = List only).`
          : `Done! Full details (units, unit price, tax, fees, dates, status) for all ${total} order(s).`
    });
  } catch (err) {
    await setJobState({
      running: false,
      message: `Error reading order pages: ${err && err.message ? err.message : String(err)}`
    });
  } finally {
    jobRunning = false;
    if (workerTabId !== null) {
      try {
        await chrome.tabs.remove(workerTabId);
      } catch {}
    }
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return;
  if (msg.type === "START_DETAIL_JOB" || msg.type === "START_SAMS_DETAIL_JOB") {
    if (jobRunning) {
      sendResponse({ ok: false, busy: true });
      return;
    }
    runDetailJob(msg.orders || [], msg.accountLabel || "Personal");
    sendResponse({ ok: true });
  } else if (msg.type === "STOP_DETAIL_JOB" || msg.type === "STOP_SAMS_DETAIL_JOB") {
    stopRequested = true;
    sendResponse({ ok: true });
  }
});
