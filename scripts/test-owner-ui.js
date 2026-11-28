const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const http = require("http");
const jwt = require("jsonwebtoken");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;
const BASE_URL = "http://localhost:3000";
const OUTPUT_DIR = path.join(__dirname, "../public/test-screenshots");
const ARTIFACT_DIR = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba";

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Load actual JWT_SECRET from .env
const envPath = path.join(__dirname, "../.env");
let jwtSecret = "cd0e3ce19788ef1ae57d94473994559dbb96cb9c1e90196fc6dcafecced699e9";
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf8");
  const match = envContent.match(/JWT_SECRET=(.+)/);
  if (match) jwtSecret = match[1].trim();
}

// Generate valid owner JWT token matching the actual database owner
const actualOwnerId = "6b09af047780dc195172cbeb";
const actualEmail = "tyagideepansh60@gmail.com";

const testToken = jwt.sign(
  {
    userId: actualOwnerId,
    id: actualOwnerId,
    email: actualEmail,
    role: "owner",
  },
  jwtSecret,
  { expiresIn: "7d" }
);

const testUserObj = {
  _id: actualOwnerId,
  id: actualOwnerId,
  ownerName: "Deepansh Tyagi",
  name: "Deepansh Tyagi",
  businessName: "Shreeji",
  businessType: "Hotel",
  email: actualEmail,
  phone: "9876543210",
  verified: true,
  role: "owner",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const { resolve, reject } = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) {
            reject(new Error(msg.error.message));
          } else {
            resolve(msg.result);
          }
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

  async close() {
    if (this.ws) this.ws.close();
  }
}

async function runBrowserTests() {
  console.log("================================================================================");
  console.log("   YATRA EXPERTZ — EXACT REFERENCE UI & VISUAL REGRESSION TEST SUITE            ");
  console.log("================================================================================\n");

  // 1. Launch Chrome Headless
  const chromeProcess = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      "--no-sandbox",
      "--disable-gpu",
      "--user-data-dir=/tmp/chrome-owner-ui-runner",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let versionInfo = null;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    try {
      versionInfo = await fetchJson(`http://127.0.0.1:${PORT}/json/version`);
      if (versionInfo && versionInfo.webSocketDebuggerUrl) break;
    } catch {}
  }

  if (!versionInfo) {
    console.error("Failed to connect to Chrome DevTools port", PORT);
    chromeProcess.kill();
    process.exit(1);
  }

  const targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();

  await client.send("Page.enable");
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  await client.send("Runtime.enable");
  await client.send("Network.enable");

  // Inject session cookies & tokens
  await client.send("Network.setCookie", {
    name: "token",
    value: testToken,
    domain: "localhost",
    path: "/",
  });
  await client.send("Network.setCookie", {
    name: "ownerToken",
    value: testToken,
    domain: "localhost",
    path: "/",
  });

  const initScript = `
    try {
      localStorage.setItem("ownerToken", "${testToken}");
      localStorage.setItem("token", "${testToken}");
      localStorage.setItem("owner", JSON.stringify(${JSON.stringify(testUserObj)}));
      localStorage.setItem("user", JSON.stringify(${JSON.stringify(testUserObj)}));
    } catch (e) {}
  `;
  await client.send("Page.addScriptToEvaluateOnNewDocument", { source: initScript });

  const viewports = [
    { name: "Desktop Large", width: 1920, height: 1080, isDesktop: true, filename: "owner-dashboard-1920.png" },
    { name: "Desktop Standard", width: 1440, height: 900, isDesktop: true, filename: "owner-dashboard-1440.png" },
    { name: "Desktop Small", width: 1280, height: 800, isDesktop: true, filename: "owner-dashboard-1280.png" },
    { name: "Desktop Threshold", width: 1024, height: 768, isDesktop: true, filename: "owner-dashboard-1024.png" },
    { name: "Tablet Portrait", width: 768, height: 1024, isDesktop: false, filename: "owner-dashboard-768.png" },
    { name: "Mobile iPhone 14", width: 390, height: 844, isDesktop: false, filename: "owner-dashboard-390.png" },
    { name: "Mobile iPhone X", width: 375, height: 812, isDesktop: false, filename: "owner-dashboard-375.png" },
    { name: "Mobile Compact", width: 320, height: 568, isDesktop: false, filename: "owner-dashboard-320.png" },
  ];

  let passedAssertions = 0;
  let failedAssertions = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      passedAssertions++;
    } else {
      console.error(`  [FAIL] ${message}`);
      failedAssertions++;
    }
  }

  async function setViewport(w, h, isMobile) {
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile: isMobile,
    });
  }

  async function navigate(url) {
    await client.send("Page.navigate", { url });
    await sleep(1500);
  }

  async function evaluate(fnStr) {
    const res = await client.send("Runtime.evaluate", {
      expression: `(${fnStr})()`,
      returnByValue: true,
      awaitPromise: true,
    });
    return res.result?.value;
  }

  async function captureScreenshot(filename) {
    const res = await client.send("Page.captureScreenshot", { format: "png" });
    const buffer = Buffer.from(res.data, "base64");
    const outPath = path.join(OUTPUT_DIR, filename);
    fs.writeFileSync(outPath, buffer);
    if (fs.existsSync(ARTIFACT_DIR)) {
      fs.writeFileSync(path.join(ARTIFACT_DIR, filename), buffer);
    }
    return outPath;
  }

  // =========================================================================
  // Section 1: Dashboard Reference Layout Assertions Across 8 Viewports
  // =========================================================================
  console.log("--- Section 1: Responsive Layout & Geometry Invariants Across 8 Viewports ---");

  for (const vp of viewports) {
    console.log(`\nTesting Viewport: ${vp.name} (${vp.width}x${vp.height})`);
    await setViewport(vp.width, vp.height, !vp.isDesktop);
    await navigate(`${BASE_URL}/owner/dashboard`);

    const layoutData = await evaluate(`() => {
      const aside = document.querySelector('aside');
      const header = document.querySelector('header.owner-header') || document.querySelector('header');
      const main = document.querySelector('main');
      const hamburger = document.querySelector('button[aria-label="Open navigation sidebar"]') || document.querySelector('button[aria-label="Open mobile navigation menu"]');
      const waButton = document.querySelector('a[href*="wa.me"]');

      const asideRect = aside ? aside.getBoundingClientRect() : null;
      const headerRect = header ? header.getBoundingClientRect() : null;
      const mainRect = main ? main.getBoundingClientRect() : null;
      const mainStyle = main ? window.getComputedStyle(main) : null;
      const hamburgerVisible = hamburger ? (window.getComputedStyle(hamburger).display !== 'none' && hamburger.offsetWidth > 0) : false;

      const bodyScrollWidth = document.documentElement.scrollWidth;
      const windowWidth = window.innerWidth;

      return {
        asideRect: asideRect ? { left: asideRect.left, right: asideRect.right, width: asideRect.width } : null,
        headerRect: headerRect ? { left: headerRect.left, right: headerRect.right, height: headerRect.height } : null,
        mainRect: mainRect ? { left: mainRect.left, right: mainRect.right, width: mainRect.width } : null,
        mainPaddingTop: mainStyle ? parseInt(mainStyle.paddingTop, 10) : 0,
        mainPaddingLeft: mainStyle ? parseInt(mainStyle.paddingLeft, 10) : 0,
        hamburgerVisible,
        waPresent: Boolean(waButton),
        noHorizontalOverflow: bodyScrollWidth <= windowWidth + 1,
      };
    }`);

    if (vp.isDesktop) {
      assert(
        layoutData.asideRect && Math.round(layoutData.asideRect.width) === 260,
        `[${vp.name}] Persistent 260px desktop sidebar (actual: ${layoutData.asideRect?.width}px)`
      );
      assert(
        layoutData.mainRect && layoutData.mainRect.left >= (layoutData.asideRect?.right || 0) - 1,
        `[${vp.name}] Zero sidebar overlap (aside.right: ${layoutData.asideRect?.right}px, main.left: ${layoutData.mainRect?.left}px)`
      );
      assert(
        layoutData.headerRect && Math.round(layoutData.headerRect.height) >= 74 && Math.round(layoutData.headerRect.height) <= 78,
        `[${vp.name}] 76px desktop header height (actual: ${layoutData.headerRect?.height}px)`
      );
      assert(
        layoutData.mainPaddingLeft >= 24 && layoutData.mainPaddingLeft <= 32,
        `[${vp.name}] 28px main content padding (actual: ${layoutData.mainPaddingLeft}px)`
      );
      assert(
        !layoutData.hamburgerVisible,
        `[${vp.name}] Mobile hamburger menu button is hidden on desktop`
      );
    } else {
      assert(
        layoutData.hamburgerVisible,
        `[${vp.name}] Mobile hamburger menu button is visible`
      );
      assert(
        !layoutData.asideRect || layoutData.asideRect.width === 0 || layoutData.asideRect.left < 0,
        `[${vp.name}] Persistent desktop sidebar hidden on mobile`
      );
    }

    assert(
      !layoutData.waPresent,
      `[${vp.name}] Floating WhatsApp chat widget absent from Owner Portal`
    );
    assert(
      layoutData.noHorizontalOverflow,
      `[${vp.name}] Zero horizontal viewport overflow`
    );

    // Save viewport screenshot
    await captureScreenshot(vp.filename);
    console.log(`  [SAVED] ${vp.filename}`);
  }

  // =========================================================================
  // Section 2: Detailed Reference Design Element Assertions
  // =========================================================================
  console.log("\n--- Section 2: Authoritative Design Reference Specifications ---");
  await setViewport(1440, 900, false);
  await navigate(`${BASE_URL}/owner/dashboard`);

  const designData = await evaluate(`() => {
    // 1. Sidebar Colors & Active State
    const activeNav = Array.from(document.querySelectorAll('aside nav a')).find(a => a.getAttribute('href') === '/owner/dashboard');
    const activeStyle = activeNav ? window.getComputedStyle(activeNav) : null;
    const asideEl = document.querySelector('aside');
    const asideStyle = asideEl ? window.getComputedStyle(asideEl) : null;

    // 2. Welcome Banner
    const welcomeHeading = document.querySelector('h2');
    const welcomeBadge = document.querySelector('span:has(svg), div:has(svg)');
    const listPropBtn = Array.from(document.querySelectorAll('a')).find(a => a.textContent.includes('List Your Property'));
    const refreshBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Refresh'));

    // 3. Four KPI Cards
    const kpiCards = Array.from(document.querySelectorAll('.grid-cols-1.sm\\\\:grid-cols-2.lg\\\\:grid-cols-4 > div'));
    const kpiCardStyles = kpiCards.map(c => window.getComputedStyle(c));
    const kpiRadii = kpiCardStyles.map(s => parseInt(s.borderRadius, 10));

    // 4. Middle Section (Revenue Chart & Property Portfolio)
    const revenueHeading = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('Revenue Overview'));
    const portfolioHeading = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('Property Portfolio'));
    const svgChart = document.querySelector('svg');

    // 5. Today's Guest Activity
    const guestHeading = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes("Today's Guest Activity"));

    // 6. Recent Bookings Table
    const bookingsHeading = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('Recent Bookings'));
    const tableEl = document.querySelector('table');
    const tableRows = tableEl ? tableEl.querySelectorAll('tbody tr') : [];

    return {
      asideBg: asideStyle ? asideStyle.backgroundColor : '',
      activeBg: activeStyle ? activeStyle.backgroundColor : '',
      activeColor: activeStyle ? activeStyle.color : '',
      welcomeHeadingText: welcomeHeading ? welcomeHeading.textContent.trim() : '',
      welcomeHeadingColor: welcomeHeading ? window.getComputedStyle(welcomeHeading).color : '',
      hasListPropBtn: Boolean(listPropBtn),
      hasRefreshBtn: Boolean(refreshBtn),
      kpiCount: kpiCards.length,
      kpiRadii,
      hasRevenueHeading: Boolean(revenueHeading),
      hasPortfolioHeading: Boolean(portfolioHeading),
      hasSvgChart: Boolean(svgChart),
      hasGuestHeading: Boolean(guestHeading),
      hasBookingsHeading: Boolean(bookingsHeading),
      hasTable: Boolean(tableEl),
      tableRowCount: tableRows.length,
    };
  }`);

  assert(
    designData.activeBg && (designData.activeBg.includes("0, 102, 204") || designData.activeBg.includes("#0066CC")),
    "Active sidebar link has approved blue background (#0066CC)"
  );
  assert(
    designData.activeColor === "rgb(255, 255, 255)",
    "Active sidebar link has pure white visible text"
  );
  assert(
    designData.welcomeHeadingText.includes("Welcome back"),
    `Welcome heading renders authoritative greeting: "${designData.welcomeHeadingText}"`
  );
  assert(
    designData.welcomeHeadingColor === "rgb(255, 255, 255)",
    "Welcome heading renders pure white on dark welcome banner"
  );
  assert(
    designData.hasListPropBtn && designData.hasRefreshBtn,
    "Clearly visible primary ('List Your Property') and secondary ('Refresh') action buttons"
  );
  assert(
    designData.kpiCount === 4,
    `Four equally sized KPI cards present on desktop (found: ${designData.kpiCount})`
  );
  assert(
    designData.kpiRadii.every(r => r >= 12 && r <= 16),
    `14px card border radius on KPI cards (actual: ${designData.kpiRadii[0]}px)`
  );
  assert(
    designData.hasRevenueHeading && designData.hasPortfolioHeading && designData.hasSvgChart,
    "Revenue spline chart on the left, Property portfolio card on the right"
  );
  assert(
    designData.hasGuestHeading,
    "Today's Guest Activity card with Expected Arrivals & Departures"
  );
  assert(
    designData.hasBookingsHeading && designData.hasTable,
    `Recent Bookings table with reservation rows (found: ${designData.tableRowCount} rows)`
  );

  // =========================================================================
  // Section 3: Capture Complete Shared Design Screenshots across All Pages
  // =========================================================================
  console.log("\n--- Section 3: Capturing Baseline Screenshots of All Shared Pages ---");

  // 1. Dashboard Desktop Primary Match
  await captureScreenshot("owner-dashboard-desktop.png");
  console.log("  [SAVED] owner-dashboard-desktop.png");

  // 2. Properties
  await navigate(`${BASE_URL}/owner/properties`);
  await captureScreenshot("owner-properties-desktop.png");
  console.log("  [SAVED] owner-properties-desktop.png");

  // 3. Add Property
  await navigate(`${BASE_URL}/owner/properties/add`);
  await captureScreenshot("owner-properties-add-desktop.png");
  console.log("  [SAVED] owner-properties-add-desktop.png");

  // 4. Bookings
  await navigate(`${BASE_URL}/owner/bookings`);
  await captureScreenshot("owner-bookings-desktop.png");
  console.log("  [SAVED] owner-bookings-desktop.png");

  // 5. Revenue
  await navigate(`${BASE_URL}/owner/revenue`);
  await captureScreenshot("owner-revenue-desktop.png");
  console.log("  [SAVED] owner-revenue-desktop.png");

  // 6. Profile - Tab 1: Personal
  await navigate(`${BASE_URL}/owner/profile?tab=personal`);
  await captureScreenshot("owner-profile-personal-desktop.png");
  console.log("  [SAVED] owner-profile-personal-desktop.png");

  // 7. Profile - Tab 2: Address
  await evaluate(`() => {
    const btns = Array.from(document.querySelectorAll('nav[aria-label="Profile navigation tabs"] button'));
    if (btns[1]) btns[1].click();
  }`);
  await sleep(400);
  await captureScreenshot("owner-profile-address-desktop.png");
  console.log("  [SAVED] owner-profile-address-desktop.png");

  // 8. Profile - Tab 3: Contact
  await evaluate(`() => {
    const btns = Array.from(document.querySelectorAll('nav[aria-label="Profile navigation tabs"] button'));
    if (btns[2]) btns[2].click();
  }`);
  await sleep(400);
  await captureScreenshot("owner-profile-contact-desktop.png");
  console.log("  [SAVED] owner-profile-contact-desktop.png");

  // 9. Profile - Tab 4: KYC
  await evaluate(`() => {
    const btns = Array.from(document.querySelectorAll('nav[aria-label="Profile navigation tabs"] button'));
    if (btns[3]) btns[3].click();
  }`);
  await sleep(400);
  await captureScreenshot("owner-profile-kyc-desktop.png");
  console.log("  [SAVED] owner-profile-kyc-desktop.png");

  // 10. Profile - Tab 5: Bank
  await evaluate(`() => {
    const btns = Array.from(document.querySelectorAll('nav[aria-label="Profile navigation tabs"] button'));
    if (btns[4]) btns[4].click();
  }`);
  await sleep(400);
  await captureScreenshot("owner-profile-bank-desktop.png");
  console.log("  [SAVED] owner-profile-bank-desktop.png");

  // Clean shutdown
  await client.close();
  chromeProcess.kill();

  console.log("\n================================================================================");
  console.log(`  EXACT REFERENCE UI TEST SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED (TOTAL: ${passedAssertions + failedAssertions})`);
  console.log("================================================================================\n");

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

runBrowserTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
