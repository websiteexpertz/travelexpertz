const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const http = require("http");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;
const REF_IMAGE_PATH = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba/yatra-dashboard-populated.png";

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

async function inspectReference() {
  const chromeProcess = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      "--no-sandbox",
      "--disable-gpu",
      "--allow-file-access-from-files",
      "--user-data-dir=/tmp/chrome-inspect-ref",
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
  await client.send("Runtime.enable");

  // Read the reference image base64
  const imgBuffer = fs.readFileSync(REF_IMAGE_PATH);
  const base64Data = imgBuffer.toString("base64");

  // Create an HTML page in Chrome that loads the image into a canvas and inspects row by row, column by column
  const inspectHtml = `
    <!DOCTYPE html>
    <html>
    <body>
      <canvas id="c"></canvas>
      <script>
        const img = new Image();
        img.src = "data:image/png;base64,${base64Data}";
        window.imageLoaded = new Promise(resolve => {
          img.onload = () => {
            const canvas = document.getElementById("c");
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            resolve({ width: img.width, height: img.height });
          };
        });

        window.analyze = () => {
          const canvas = document.getElementById("c");
          const ctx = canvas.getContext("2d");
          const w = canvas.width;
          const h = canvas.height;
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;

          function getPixel(x, y) {
            const idx = (y * w + x) * 4;
            return [data[idx], data[idx+1], data[idx+2], data[idx+3]];
          }

          function isColor(p, r, g, b, tol = 10) {
            return Math.abs(p[0] - r) <= tol && Math.abs(p[1] - g) <= tol && Math.abs(p[2] - b) <= tol;
          }

          // 1. Detect sidebar boundary (scanning horizontally at y=300)
          let sidebarRight = 0;
          for (let x = 0; x < 500; x++) {
            const p = getPixel(x, 300);
            // sidebar is dark navy ~ #0A101D / #0F172A (r < 30, g < 40, b < 60)
            if (p[0] > 100 || p[1] > 100 || p[2] > 100) {
              sidebarRight = x;
              break;
            }
          }

          // 2. Detect header height (scanning vertically at x=400)
          let headerBottom = 0;
          for (let y = 0; y < 200; y++) {
            const p = getPixel(400, y);
            // header is white, beneath header is main bg (#F8FAFC) or border (#E2E8F0)
            // check when pixel changes from pure white / border to background
            if (y > 30 && (p[0] < 250 || p[1] < 250 || p[2] < 250)) {
              headerBottom = y;
              break;
            }
          }

          // 3. Detect welcome banner
          // Scanning vertically from headerBottom at x=400
          let bannerTop = 0;
          let bannerBottom = 0;
          let bannerLeft = 0;
          let bannerRight = 0;

          for (let y = headerBottom; y < 400; y++) {
            const p = getPixel(400, y);
            // banner is dark navy ~ #0F172A / #111827 (r < 40, g < 50, b < 70)
            if (p[0] < 40 && p[1] < 50 && p[2] < 70 && !bannerTop) {
              bannerTop = y;
            } else if (bannerTop && (p[0] > 100 || p[1] > 100 || p[2] > 100)) {
              bannerBottom = y;
              break;
            }
          }

          // Find banner horizontal boundaries at y = bannerTop + 40
          for (let x = sidebarRight; x < w; x++) {
            const p = getPixel(x, bannerTop + 40);
            if (!bannerLeft && p[0] < 40 && p[1] < 50 && p[2] < 70) {
              bannerLeft = x;
            } else if (bannerLeft && (p[0] > 100 || p[1] > 100 || p[2] > 100)) {
              bannerRight = x;
              break;
            }
          }

          // 4. Detect KPI cards
          // Scanning vertically below bannerBottom at x = bannerLeft + 100
          let kpiTop = 0;
          let kpiBottom = 0;
          for (let y = bannerBottom; y < bannerBottom + 400; y++) {
            const p = getPixel(bannerLeft + 100, y);
            // card is white surrounded by #F8FAFC
            if (p[0] > 250 && p[1] > 250 && p[2] > 250 && !kpiTop) {
              kpiTop = y;
            } else if (kpiTop && (p[0] < 250 || p[1] < 250 || p[2] < 250)) {
              kpiBottom = y;
              break;
            }
          }

          // Scanning horizontally across KPI cards at y = kpiTop + 40
          const kpiCards = [];
          let inCard = false;
          let cardStart = 0;
          for (let x = bannerLeft; x <= bannerRight; x++) {
            const p = getPixel(x, kpiTop + 40);
            const isCard = (p[0] > 250 && p[1] > 250 && p[2] > 250);
            if (isCard && !inCard) {
              inCard = true;
              cardStart = x;
            } else if (!isCard && inCard) {
              inCard = false;
              kpiCards.push({ left: cardStart, right: x, width: x - cardStart });
            }
          }

          // 5. Detect Middle section (Revenue Overview & Property Portfolio)
          let middleTop = 0;
          let middleBottom = 0;
          for (let y = kpiBottom + 5; y < kpiBottom + 600; y++) {
            const p = getPixel(bannerLeft + 100, y);
            if (p[0] > 250 && p[1] > 250 && p[2] > 250 && !middleTop) {
              middleTop = y;
            } else if (middleTop && (p[0] < 250 || p[1] < 250 || p[2] < 250)) {
              middleBottom = y;
              break;
            }
          }

          // Horizontal breakdown of middle section at y = middleTop + 50
          const middleCards = [];
          inCard = false;
          cardStart = 0;
          for (let x = bannerLeft; x <= bannerRight; x++) {
            const p = getPixel(x, middleTop + 50);
            const isCard = (p[0] > 250 && p[1] > 250 && p[2] > 250);
            if (isCard && !inCard) {
              inCard = true;
              cardStart = x;
            } else if (!isCard && inCard) {
              inCard = false;
              middleCards.push({ left: cardStart, right: x, width: x - cardStart });
            }
          }

          // 6. Detect Today's Guest Activity
          let guestTop = 0;
          let guestBottom = 0;
          for (let y = middleBottom + 5; y < middleBottom + 400; y++) {
            const p = getPixel(bannerLeft + 100, y);
            if (p[0] > 250 && p[1] > 250 && p[2] > 250 && !guestTop) {
              guestTop = y;
            } else if (guestTop && (p[0] < 250 || p[1] < 250 || p[2] < 250)) {
              guestBottom = y;
              break;
            }
          }

          // 7. Detect Recent Bookings
          let bookingsTop = 0;
          let bookingsBottom = 0;
          for (let y = guestBottom + 5; y < guestBottom + 400; y++) {
            const p = getPixel(bannerLeft + 100, y);
            if (p[0] > 250 && p[1] > 250 && p[2] > 250 && !bookingsTop) {
              bookingsTop = y;
            } else if (bookingsTop && (p[0] < 250 || p[1] < 250 || p[2] < 250)) {
              bookingsBottom = y;
              break;
            }
          }

          return {
            dimensions: { width: w, height: h },
            sidebar: { right: sidebarRight, width: sidebarRight },
            header: { bottom: headerBottom, height: headerBottom },
            mainPadding: {
              left: bannerLeft - sidebarRight,
              top: bannerTop - headerBottom,
              right: w - bannerRight,
            },
            banner: {
              top: bannerTop,
              bottom: bannerBottom,
              height: bannerBottom - bannerTop,
              left: bannerLeft,
              right: bannerRight,
              width: bannerRight - bannerLeft,
            },
            kpis: {
              top: kpiTop,
              bottom: kpiBottom,
              height: kpiBottom - kpiTop,
              gapFromBanner: kpiTop - bannerBottom,
              cards: kpiCards,
              cardGap: kpiCards.length > 1 ? kpiCards[1].left - kpiCards[0].right : 0,
            },
            middle: {
              top: middleTop,
              bottom: middleBottom,
              height: middleBottom - middleTop,
              gapFromKpis: middleTop - kpiBottom,
              cards: middleCards,
              cardGap: middleCards.length > 1 ? middleCards[1].left - middleCards[0].right : 0,
            },
            guest: {
              top: guestTop,
              bottom: guestBottom,
              height: guestBottom - guestTop,
              gapFromMiddle: guestTop - middleBottom,
            },
            bookings: {
              top: bookingsTop,
              bottom: bookingsBottom,
              height: bookingsBottom - guestBottom,
              gapFromGuest: bookingsTop - guestBottom,
            }
          };
        };
      </script>
    </body>
    </html>
  `;

  // Navigate to blank and set content
  await client.send("Page.navigate", { url: "about:blank" });
  await client.send("Page.setDocumentContent", {
    frameId: (await client.send("Page.getFrameTree")).frameTree.frame.id,
    html: inspectHtml,
  });

  // Wait for imageLoaded
  await client.send("Runtime.evaluate", {
    expression: "window.imageLoaded",
    awaitPromise: true,
  });

  const analysis = await client.send("Runtime.evaluate", {
    expression: "window.analyze()",
    returnByValue: true,
  });

  console.log("================================================================================");
  console.log("   AUTHORITATIVE REFERENCE IMAGE PIXEL ANALYSIS RESULTS                         ");
  console.log("================================================================================\n");
  console.log(JSON.stringify(analysis.result.value, null, 2));

  await client.close();
  chromeProcess.kill();
}

inspectReference().catch(console.error);
