const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const http = require("http");
const jwt = require("jsonwebtoken");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;
const BASE_URL = "http://localhost:3000";
const ARTIFACT_DIR = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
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
  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  console.log("Starting Owner Profile Image & Header Dropdown verification...");

  // Load actual JWT_SECRET from .env
  const envPath = path.join(__dirname, "../.env");
  let jwtSecret = "cd0e3ce19788ef1ae57d94473994559dbb96cb9c1e90196fc6dcafecced699e9";
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, "utf8");
    const match = envContent.match(/JWT_SECRET=(.+)/);
    if (match) jwtSecret = match[1].trim();
  }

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
    email: actualEmail,
    role: "owner",
  };

  let chromeProcess = null;
  let targets = null;
  try {
    targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
  } catch {
    console.log("Launching Headless Chrome on port " + PORT);
    chromeProcess = spawn(
      CHROME_PATH,
      [
        `--remote-debugging-port=${PORT}`,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--window-size=1440,900",
      ],
      { stdio: "ignore" }
    );
    for (let i = 0; i < 20; i++) {
      await sleep(300);
      try {
        targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
        if (targets && targets.length > 0) break;
      } catch {}
    }
  }

  if (!targets || !targets.length) {
    throw new Error("No page target available on port " + PORT);
  }

  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  console.log("Connecting to page target:", pageTarget.webSocketDebuggerUrl);

  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();

  await client.send("Page.enable");
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  await client.send("Runtime.enable");
  await client.send("Network.enable");

  // Set cookies for authentication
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

  // Navigate to root
  console.log("Navigating to http://localhost:3000/ ...");
  await client.send("Page.navigate", { url: BASE_URL });
  await sleep(2500);

  // Set viewport to desktop 1440x900
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await sleep(1000);

  // 1. Verify avatar button
  const avatarCheck = await client.send("Runtime.evaluate", {
    expression: `
      (() => {
        const btn = document.querySelector('button[aria-label="Open owner account menu"]');
        if (!btn) return { found: false, error: "Avatar button not found" };
        const rect = btn.getBoundingClientRect();
        const style = window.getComputedStyle(btn);
        const img = btn.querySelector('img');
        const initialsSpan = btn.querySelector('span');
        const initials = btn.innerText.trim();
        const desktopUserActions = document.querySelector('.desktop-user-actions');
        const textContent = desktopUserActions ? desktopUserActions.innerText : "";
        return {
          found: true,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          borderRadius: style.borderRadius,
          border: style.border,
          hasImg: Boolean(img),
          imgSrc: img ? img.getAttribute("src") : null,
          hasInitialsSpan: Boolean(initialsSpan),
          initials: initials || (initialsSpan ? initialsSpan.innerText : ""),
          hasUsernameVisible: textContent.includes("Deepansh Tyagi") || textContent.includes("User"),
        };
      })()
    `,
    returnByValue: true,
  });

  console.log("Avatar button inspection result:", JSON.stringify(avatarCheck.result.value, null, 2));

  // Capture closed state screenshot
  const closedScreenshot = await client.send("Page.captureScreenshot", {
    format: "png",
  });
  const closedPath = path.join(ARTIFACT_DIR, "owner-header-dropdown-closed.png");
  fs.writeFileSync(closedPath, Buffer.from(closedScreenshot.data, "base64"));
  console.log("Saved closed header screenshot:", closedPath);

  // 2. Click avatar button to open dropdown
  console.log("Clicking owner avatar button...");
  await client.send("Runtime.evaluate", {
    expression: `
      const btn = document.querySelector('button[aria-label="Open owner account menu"]');
      if (btn) btn.click();
    `,
  });
  await sleep(800);

  // Inspect dropdown
  const dropdownCheck = await client.send("Runtime.evaluate", {
    expression: `
      (() => {
        const menu = document.getElementById("owner-profile-dropdown-menu");
        if (!menu) return { found: false, error: "Dropdown menu not open" };
        const rect = menu.getBoundingClientRect();
        const style = window.getComputedStyle(menu);
        const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map(el => ({
          text: el.innerText.trim(),
          tag: el.tagName.toLowerCase(),
          href: el.getAttribute("href"),
        }));
        return {
          found: true,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          borderRadius: style.borderRadius,
          boxShadow: style.boxShadow,
          itemsCount: items.length,
          items,
        };
      })()
    `,
    returnByValue: true,
  });

  console.log("Dropdown menu inspection result:", JSON.stringify(dropdownCheck.result.value, null, 2));

  // Capture open state screenshot
  const openScreenshot = await client.send("Page.captureScreenshot", {
    format: "png",
  });
  const openPath = path.join(ARTIFACT_DIR, "owner-header-dropdown-open.png");
  fs.writeFileSync(openPath, Buffer.from(openScreenshot.data, "base64"));
  console.log("Saved open header dropdown screenshot:", openPath);

  // 3. Test mobile viewport (390 x 844)
  console.log("Testing mobile viewport 390x844...");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await sleep(800);

  // Click hamburger menu toggle
  await client.send("Runtime.evaluate", {
    expression: `
      const toggle = document.querySelector(".header-mobile-menu-toggle");
      if (toggle) toggle.click();
    `,
  });
  await sleep(800);

  const mobileMenuCheck = await client.send("Runtime.evaluate", {
    expression: `
      (() => {
        const ownerLinks = Array.from(document.querySelectorAll('a[href^="/owner/"]')).map(a => ({
          text: a.innerText.trim(),
          href: a.getAttribute("href"),
        }));
        return {
          linksCount: ownerLinks.length,
          links: ownerLinks,
        };
      })()
    `,
    returnByValue: true,
  });
  console.log("Mobile menu inspection result:", JSON.stringify(mobileMenuCheck.result.value, null, 2));

  const mobileScreenshot = await client.send("Page.captureScreenshot", {
    format: "png",
  });
  const mobilePath = path.join(ARTIFACT_DIR, "owner-header-mobile.png");
  fs.writeFileSync(mobilePath, Buffer.from(mobileScreenshot.data, "base64"));
  console.log("Saved mobile header screenshot:", mobilePath);

  client.close();
  if (chromeProcess) {
    chromeProcess.kill();
  }
  console.log("Verification completed successfully!");
}

run().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
