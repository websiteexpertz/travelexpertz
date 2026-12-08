// Authenticated mobile audit: injects role session then audits routes.
// Usage: AUTH=owner|traveller|admin WIDTH=375 node scripts/mobile-audit-auth.js route...
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const { MongoClient } = require("mongodb");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = parseInt(process.env.CDP_PORT || "9500", 10);
const BASE = process.env.BASE_URL || "http://localhost:3000";
const WIDTH = parseInt(process.env.WIDTH || "375", 10);
const HEIGHT = parseInt(process.env.HEIGHT || "812", 10);
const SETTLE_MS = parseInt(process.env.SETTLE_MS || "2500", 10);
const AUTH = process.env.AUTH || "owner";

const ROUTES = {
  owner: [
    "/owner/dashboard", "/owner/properties", "/owner/properties/add",
    "/owner/bookings", "/owner/revenue", "/owner/deals",
    "/owner/deals/create", "/owner/profile",
  ],
  traveller: [
    "/traveller/dashboard", "/traveller/profile", "/traveller/bookings",
    "/traveller/payments", "/traveller/reviews", "/traveller/wishlist",
    "/traveller/support", "/traveller/settings", "/traveller/security",
  ],
  admin: [
    "/admin", "/admin/bookings", "/admin/users", "/admin/hotels",
    "/admin/homestays", "/admin/packages", "/admin/deals", "/admin/events",
    "/admin/blogs", "/admin/destinations", "/admin/inquiries",
    "/admin/property-approvals", "/admin/reviews", "/admin/services",
    "/admin/service-bookings", "/admin/cab-bookings", "/admin/cabs",
    "/admin/communications", "/admin/testimonials", "/admin/faqs",
    "/admin/hero-banners", "/admin/luxury", "/admin/whyus",
    "/admin/about", "/admin/about-us-images", "/admin/cancellation-policy",
    "/admin/form-fields", "/admin/hotel-destinations", "/admin/destinations-cms",
  ],
};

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
      this.ws.onopen = resolve; this.ws.onerror = reject;
      this.ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id && this.callbacks.has(m.id)) {
          const { resolve, reject } = this.callbacks.get(m.id);
          this.callbacks.delete(m.id);
          m.error ? reject(new Error(m.error.message)) : resolve(m.result);
        } else if (m.method) this.listeners.forEach((fn) => fn(m));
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
  const offenders = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.position === "fixed") continue;
    if (r.width > vw + 1 || r.right > vw + 1) {
      const pr = el.parentElement ? el.parentElement.getBoundingClientRect() : { width: vw };
      if (el.parentElement && (pr.width > vw + 1 || pr.right > vw + 1)) continue;
      let p = el.parentElement, scrollable = false;
      while (p) { const ox = getComputedStyle(p).overflowX; if ((ox === "auto" || ox === "scroll") && p.scrollWidth > p.clientWidth + 1) { scrollable = true; break; } p = p.parentElement; }
      if (scrollable) continue;
      let sel = el.tagName.toLowerCase();
      if (el.id) sel += "#" + el.id;
      if (el.className && typeof el.className === "string") sel += "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".");
      offenders.push({ sel, l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), txt: (el.textContent || "").trim().slice(0, 40) });
      if (offenders.length >= 10) break;
    }
  }
  return { vw, docW, overflow: docW > vw + 1, offenders, url: location.pathname };
})()`;

function loadEnv() {
  const env = {};
  for (const f of [".env.local", ".env"]) {
    try {
      for (const l of fs.readFileSync(f, "utf8").split("\n")) {
        const m = l.match(/^([A-Z_]+)=(.*)$/);
        if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    } catch {}
  }
  return env;
}

async function buildAuthInjection(env) {
  if (AUTH === "admin") {
    const token = fs.readFileSync("/tmp/admin-token.txt", "utf8").trim();
    return `localStorage.setItem("adminToken","${token}");document.cookie="adminToken=${token};path=/;max-age=604800";`;
  }
  if (AUTH === "owner") {
    const token = jwt.sign(
      { userId: "6b09af047780dc195172cbeb", id: "6b09af047780dc195172cbeb", email: "tyagideepansh60@gmail.com", role: "owner" },
      env.JWT_SECRET || "your-secret-key",
      { expiresIn: "7d" }
    );
    const userObj = { _id: "6b09af047780dc195172cbeb", id: "6b09af047780dc195172cbeb", ownerName: "Deepansh Tyagi", name: "Deepansh Tyagi", businessName: "Shreeji", email: "tyagideepansh60@gmail.com", role: "owner", verified: true };
    return `localStorage.setItem("ownerToken","${token}");localStorage.setItem("token","${token}");localStorage.setItem("owner",${JSON.stringify(JSON.stringify(userObj))});localStorage.setItem("user",${JSON.stringify(JSON.stringify(userObj))});document.cookie="ownerToken=${token};path=/;max-age=604800";`;
  }
  if (AUTH === "traveller") {
    const token = jwt.sign(
      { userId: "6b16fea6a50c555158e72ce3", email: "trioblissstayz@gmail.com", role: "user" },
      env.JWT_ACCESS_SECRET || "access-secret-change-in-production",
      { expiresIn: "15m" }
    );
    const userObj = { _id: "6b16fea6a50c555158e72ce3", id: "6b16fea6a50c555158e72ce3", name: "Swati kapoor", email: "trioblissstayz@gmail.com", role: "user" };
    return `localStorage.setItem("token","${token}");localStorage.setItem("user",${JSON.stringify(JSON.stringify(userObj))});document.cookie="accessToken=${token};path=/;max-age=900";`;
  }
  return "";
}

async function auditRoute(client, route) {
  const nav = client.send("Page.navigate", { url: BASE + route });
  await Promise.race([
    new Promise((resolve) => {
      const h = (m) => { if (m.method === "Page.loadEventFired") { client.listeners = client.listeners.filter((x) => x !== h); resolve(); } };
      client.onEvent(h); setTimeout(resolve, 15000);
    }),
    nav.catch(() => {}), sleep(15000),
  ]);
  await sleep(SETTLE_MS);
  const res = await client.send("Runtime.evaluate", { expression: OVERFLOW_JS, returnByValue: true });
  const val = res.result && res.result.value;
  return { route, ...(val || { error: "no value" }) };
}

async function run() {
  const env = loadEnv();
  const injection = await buildAuthInjection(env);
  const routes = process.argv.slice(2).length ? process.argv.slice(2) : (ROUTES[AUTH] || []);

  const chromeProcess = spawn(CHROME_PATH, [
    "--headless=new", `--remote-debugging-port=${PORT}`, "--no-sandbox", "--disable-gpu",
    `--user-data-dir=/tmp/chrome-auth-audit-${AUTH}-${PORT}`, "--hide-scrollbars", "about:blank",
  ], { stdio: "ignore" });

  let targets = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try { targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`); if (targets && targets.length) break; } catch {}
  }
  if (!targets || !targets.length) { console.error("Chrome did not start"); chromeProcess.kill(); process.exit(1); }

  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });

  // Inject auth on the origin first.
  await client.send("Page.navigate", { url: BASE + "/" });
  await sleep(3000);
  await client.send("Runtime.evaluate", { expression: injection });

  const results = [];
  for (const route of routes) {
    try {
      const r = await auditRoute(client, route);
      results.push(r);
      console.log(`${r.overflow ? "OVERFLOW" : "ok      "} ${route}  (vw=${r.vw} docW=${r.docW} url=${r.url || ""})`);
      if (r.overflow) r.offenders.forEach((o) => console.log(`    -> ${o.sel}  r=${o.r} w=${o.w} "${o.txt}"`));
    } catch (e) {
      console.log(`ERROR    ${route}: ${e.message}`);
      results.push({ route, error: e.message });
    }
  }
  fs.writeFileSync(`/tmp/mobile-audit-${AUTH}-${WIDTH}.json`, JSON.stringify(results, null, 2));
  console.log(`\nDone. ${results.length} routes, ${results.filter((r) => r.overflow).length} overflow.`);
  client.close(); chromeProcess.kill(); process.exit(0);
}
run().catch((e) => { console.error(e); process.exit(1); });
