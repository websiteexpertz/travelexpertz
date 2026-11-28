const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const http = require("http");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;
const ARTIFACT_DIR = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba";

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => resolve(JSON.parse(data)));
    }).on("error", reject);
  });
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 1; this.callbacks = new Map(); }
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
  close() { if (this.ws) this.ws.close(); }
}

async function run() {
  console.log("Launching Headless Chrome for UI Inspection...");
  const chromeProcess = spawn(
    CHROME_PATH,
    [
      `--remote-debugging-port=${PORT}`,
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--window-size=1440,1200",
    ],
    { stdio: "ignore" }
  );

  let connected = false;
  for (let i = 0; i < 20; i++) {
    await sleep(300);
    try {
      await fetchJson(`http://127.0.0.1:${PORT}/json/version`);
      connected = true;
      break;
    } catch {}
  }

  if (!connected) {
    chromeProcess.kill();
    throw new Error("Could not connect to Chrome port " + PORT);
  }

  const targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
  const client = new CDPClient(targets[0].webSocketDebuggerUrl);
  await client.connect();

  await client.send("Page.enable");
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  await client.send("Runtime.enable");
  await client.send("Network.enable");

  // Load JWT credentials
  const jwt = require("jsonwebtoken");
  let jwtSecret = "cd0e3ce19788ef1ae57d94473994559dbb96cb9c1e90196fc6dcafecced699e9";
  const envContent = fs.readFileSync(path.join(__dirname, "../.env"), "utf8");
  const match = envContent.match(/JWT_SECRET=(.+)/);
  if (match) jwtSecret = match[1].trim();

  const actualOwnerId = "6b09af047780dc195172cbeb";
  const actualEmail = "tyagideepansh60@gmail.com";
  const testToken = jwt.sign(
    { userId: actualOwnerId, id: actualOwnerId, email: actualEmail, role: "owner" },
    jwtSecret,
    { expiresIn: "7d" }
  );
  const testUserObj = {
    _id: actualOwnerId, id: actualOwnerId, ownerName: "Deepansh Tyagi", name: "Deepansh Tyagi",
    businessName: "Shreeji", businessType: "Hotel", email: actualEmail, phone: "9876543210", verified: true, role: "owner"
  };

  await client.send("Network.setCookie", { name: "token", value: testToken, domain: "localhost", path: "/" });
  await client.send("Network.setCookie", { name: "ownerToken", value: testToken, domain: "localhost", path: "/" });

  const initScript = `
    try {
      localStorage.setItem("ownerToken", "${testToken}");
      localStorage.setItem("token", "${testToken}");
      localStorage.setItem("owner", JSON.stringify(${JSON.stringify(testUserObj)}));
      localStorage.setItem("user", JSON.stringify(${JSON.stringify(testUserObj)}));
    } catch (e) {}
  `;
  await client.send("Page.addScriptToEvaluateOnNewDocument", { source: initScript });

  // 1. Inspect Dashboard at 1440px
  console.log("\n==========================================");
  console.log("INSPECTING OWNER DASHBOARD (1440px)");
  console.log("==========================================");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await client.send("Page.navigate", { url: "http://localhost:3000/owner/dashboard" });
  await sleep(2500);

  const dashMetrics = await client.send("Runtime.evaluate", {
    expression: `(() => {
      const aside = document.querySelector('aside');
      const header = document.querySelector('header.owner-header');
      const main = document.querySelector('main');
      const welcome = document.querySelector('.welcome-banner');
      const kpis = document.querySelectorAll('.grid-cols-1.sm\\\\:grid-cols-2.lg\\\\:grid-cols-4 > div');
      const middleSection = document.querySelector('.grid-cols-1.lg\\\\:grid-cols-3');
      const hamburger = document.querySelector('header.owner-header button.lg\\\\:hidden');

      const s = el => el ? window.getComputedStyle(el) : {};
      const r = el => el ? el.getBoundingClientRect() : {};

      return {
        sidebarWidth: r(aside).width,
        sidebarHeight: r(aside).height,
        sidebarBg: s(aside).backgroundColor,
        headerHeight: r(header).height,
        headerBg: s(header).backgroundColor,
        hamburgerDisplay: s(hamburger).display,
        mainPaddingTop: s(main).paddingTop,
        mainPaddingLeft: s(main).paddingLeft,
        mainPaddingRight: s(main).paddingRight,
        welcomePadding: s(welcome).padding,
        welcomeRadius: s(welcome).borderRadius,
        welcomeBg: s(welcome).backgroundColor,
        kpiCount: kpis.length,
        kpi1Width: r(kpis[0]).width,
        kpi1Padding: s(kpis[0]).padding,
        kpi1Radius: s(kpis[0]).borderRadius,
        middleSectionCols: s(middleSection).gridTemplateColumns,
        bodyBg: s(document.body).backgroundColor,
      };
    })()`,
    returnByValue: true,
  });

  console.log("Dashboard Metrics:", JSON.stringify(dashMetrics.result.value, null, 2));

  const dashSs = await client.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(ARTIFACT_DIR, "current-dashboard-1440.png"), Buffer.from(dashSs.data, "base64"));
  console.log("Saved dashboard screenshot to current-dashboard-1440.png");

  // 2. Inspect Profile at 1440px
  console.log("\n==========================================");
  console.log("INSPECTING OWNER PROFILE (1440px)");
  console.log("==========================================");
  await client.send("Page.navigate", { url: "http://localhost:3000/owner/profile" });
  await sleep(2500);

  const profileMetrics = await client.send("Runtime.evaluate", {
    expression: `(() => {
      const aside = document.querySelector('aside');
      const header = document.querySelector('header.owner-header');
      const main = document.querySelector('main');
      const summaryCard = document.querySelector('.welcome-banner') || document.querySelector('main .bg-white.rounded-\\\\[14px\\\\]');
      const tabs = document.querySelectorAll('nav[aria-label="Profile navigation tabs"] button');
      const formCard = document.querySelectorAll('main .bg-white.rounded-\\\\[14px\\\\]')[1];
      const hamburger = document.querySelector('header.owner-header button.lg\\\\:hidden');

      const s = el => el ? window.getComputedStyle(el) : {};
      const r = el => el ? el.getBoundingClientRect() : {};

      return {
        sidebarWidth: r(aside).width,
        hamburgerDisplay: s(hamburger).display,
        mainPaddingTop: s(main).paddingTop,
        mainPaddingLeft: s(main).paddingLeft,
        summaryCardPadding: s(summaryCard).padding,
        summaryCardRadius: s(summaryCard).borderRadius,
        tabsCount: tabs.length,
        activeTabBg: s(tabs[0]).backgroundColor,
        formCardPadding: s(formCard).padding,
        formCardRadius: s(formCard).borderRadius,
      };
    })()`,
    returnByValue: true,
  });

  console.log("Profile Metrics:", JSON.stringify(profileMetrics.result.value, null, 2));

  const profSs = await client.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(ARTIFACT_DIR, "current-profile-1440.png"), Buffer.from(profSs.data, "base64"));
  console.log("Saved profile screenshot to current-profile-1440.png");

  client.close();
  chromeProcess.kill();
  console.log("\nUI Inspection complete successfully!");
}

run().catch((err) => {
  console.error("UI Inspection error:", err);
  process.exit(1);
});
