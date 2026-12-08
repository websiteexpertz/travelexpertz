// Mobile responsiveness audit: visits routes at mobile viewport via CDP and
// reports horizontal overflow + offending elements.
// Usage: node scripts/mobile-audit.js [width] [route1 route2 ...]
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = parseInt(process.env.CDP_PORT || "9333", 10);
const BASE = process.env.BASE_URL || "http://localhost:3000";
const WIDTH = parseInt(process.env.WIDTH || "375", 10);
const HEIGHT = parseInt(process.env.HEIGHT || "812", 10);
const SETTLE_MS = parseInt(process.env.SETTLE_MS || "2500", 10);

const ALL_ROUTES = [
  "/",
  "/hotels",
  "/hotels/search",
  "/homestays",
  "/homestays/search",
  "/luxury",
  "/packages",
  "/deals",
  "/events",
  "/services",
  "/services?service=train",
  "/railways/listing",
  "/railways/live-status",
  "/cabs",
  "/destinations",
  "/about",
  "/about-us",
  "/blogs",
  "/contact",
  "/login",
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/booking",
  "/booking/review",
  "/booking/confirm",
  "/privacy-policy",
  "/terms-and-conditions",
  "/cancellation-policy",
  "/refund-policy",
  "/review",
  "/traveller",
  "/traveller/dashboard",
  "/traveller/bookings",
  "/traveller/profile",
  "/traveller/settings",
  "/traveller/security",
  "/traveller/support",
  "/traveller/wishlist",
  "/traveller/reviews",
  "/traveller/payments",
  "/owner/dashboard",
  "/owner/properties",
  "/owner/bookings",
  "/owner/revenue",
  "/owner/deals",
  "/owner/profile",
  "/owner/auth/login",
  "/owner/auth/register",
  "/admin",
  "/admin/login",
  "/admin/bookings",
  "/admin/users",
  "/admin/hotels",
  "/admin/communications",
  "/user/profile",
  "/user/bookings",
  "/user/wishlist",
  "/user/transactions",
  "/user/cab-bookings",
];

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on("error", reject);
  });
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 1; this.callbacks = new Map(); this.listeners = []; }
  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
      this.ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id && this.callbacks.has(m.id)) {
          const { resolve, reject } = this.callbacks.get(m.id);
          this.callbacks.delete(m.id);
          if (m.error) reject(new Error(m.error.message));
          else resolve(m.result);
        } else if (m.method) {
          this.listeners.forEach((fn) => fn(m));
        }
      };
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  onEvent(fn) { this.listeners.push(fn); }
  close() { if (this.ws) this.ws.close(); }
}

const OVERFLOW_JS = `(() => {
  const vw = document.documentElement.clientWidth;
  const docW = document.documentElement.scrollWidth;
  const isScrollableX = (el) => {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const ox = getComputedStyle(p).overflowX;
      if ((ox === "auto" || ox === "scroll") && p.scrollWidth > p.clientWidth + 1) return true;
      p = p.parentElement;
    }
    return false;
  };
  const offenders = [];
  const all = document.querySelectorAll("body *");
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.position === "fixed") continue; // off-canvas/floating handled separately
    // root-cause only: element wider than viewport whose parent fits
    if (r.width > vw + 1 || r.right > vw + 1) {
      const pr = el.parentElement ? el.parentElement.getBoundingClientRect() : { width: vw };
      const parentWide = el.parentElement && (pr.width > vw + 1 || pr.right > vw + 1) && !isScrollableX(el.parentElement);
      if (parentWide) continue;
      if (isScrollableX(el)) continue;
      let sel = el.tagName.toLowerCase();
      if (el.id) sel += "#" + el.id;
      if (el.className && typeof el.className === "string") {
        sel += "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".");
      }
      offenders.push({ sel, left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), txt: (el.textContent || "").trim().slice(0, 40) });
      if (offenders.length >= 12) break;
    }
  }
  return { vw, docW, overflow: docW > vw + 1, offenders };
})()`;

async function auditRoute(client, route) {
  const url = BASE + route;
  const nav = client.send("Page.navigate", { url });
  // wait for load event or timeout
  await Promise.race([
    new Promise((resolve) => {
      const h = (m) => { if (m.method === "Page.loadEventFired") { client.listeners = client.listeners.filter((x) => x !== h); resolve(); } };
      client.onEvent(h);
      setTimeout(resolve, 15000);
    }),
    nav.catch(() => {}),
    sleep(15000),
  ]);
  await sleep(SETTLE_MS);
  const res = await client.send("Runtime.evaluate", { expression: OVERFLOW_JS, returnByValue: true });
  const val = res.result && res.result.value;
  const title = await client.send("Runtime.evaluate", { expression: "document.title", returnByValue: true });
  return { route, title: title.result && title.result.value, ...(val || { error: "no value" }) };
}

async function run() {
  const chromeProcess = spawn(
    CHROME_PATH,
    [`--headless=new`, `--remote-debugging-port=${PORT}`, "--no-sandbox", "--disable-gpu", `--user-data-dir=/tmp/chrome-mobile-audit-${PORT}`, "--hide-scrollbars", "about:blank"],
    { stdio: "ignore" }
  );

  let targets = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try {
      targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
      if (targets && targets.length) break;
    } catch {}
  }
  if (!targets || !targets.length) { console.error("Chrome did not start"); chromeProcess.kill(); process.exit(1); }

  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true,
  });
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });

  const routes = process.argv.slice(2).length ? process.argv.slice(2) : ALL_ROUTES;
  const results = [];
  for (const route of routes) {
    try {
      const r = await auditRoute(client, route);
      results.push(r);
      console.log(`${r.overflow ? "OVERFLOW" : "ok      "} ${route}  (vw=${r.vw} docW=${r.docW})`);
      if (r.overflow) {
        r.offenders.forEach((o) => console.log(`    -> ${o.sel}  right=${o.right} w=${o.w}`));
      }
    } catch (e) {
      console.log(`ERROR    ${route}: ${e.message}`);
      results.push({ route, error: e.message });
    }
  }

  fs.writeFileSync(`/tmp/mobile-audit-${WIDTH}.json`, JSON.stringify(results, null, 2));
  const overflowCount = results.filter((r) => r.overflow).length;
  console.log(`\nDone. ${results.length} routes, ${overflowCount} with horizontal overflow. Saved /tmp/mobile-audit-${WIDTH}.json`);
  client.close();
  chromeProcess.kill();
  process.exit(0);
}
run().catch((e) => { console.error(e); process.exit(1); });
