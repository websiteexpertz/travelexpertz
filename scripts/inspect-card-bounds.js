const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;
const REF_IMAGE_PATH = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba/yatra-dashboard-populated.png";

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
  const chromeProcess = spawn(
    CHROME_PATH,
    ["--headless=new", `--remote-debugging-port=${PORT}`, "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/chrome-sampler2", "about:blank"],
    { stdio: "ignore" }
  );

  let versionInfo = null;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    try {
      versionInfo = await fetchJson(`http://127.0.0.1:${PORT}/json/version`);
      if (versionInfo?.webSocketDebuggerUrl) break;
    } catch {}
  }

  const targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
  const client = new CDPClient(targets[0].webSocketDebuggerUrl);
  await client.connect();

  await client.send("Page.enable");
  await client.send("Runtime.enable");

  const b64 = fs.readFileSync(REF_IMAGE_PATH).toString("base64");
  const html = `
    <!DOCTYPE html>
    <html><body><canvas id="c"></canvas><script>
      const img = new Image();
      img.src = "data:image/png;base64,${b64}";
      window.loaded = new Promise(r => {
        img.onload = () => {
          const c = document.getElementById("c");
          c.width = img.width; c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          r({ w: img.width, h: img.height });
        };
      });

      window.findCardBounds = (y) => {
        const ctx = document.getElementById("c").getContext("2d");
        const out = [];
        let inCard = false;
        let start = 0;
        for (let x = 260; x < 1440; x++) {
          const p = ctx.getImageData(x, y, 1, 1).data;
          // check if pure white or card bg
          const isWhite = (p[0] > 250 && p[1] > 250 && p[2] > 250);
          if (isWhite && !inCard) {
            inCard = true;
            start = x;
          } else if (!isWhite && inCard) {
            inCard = false;
            out.push({ left: start, right: x, width: x - start });
          }
        }
        if (inCard) out.push({ left: start, right: 1440, width: 1440 - start });
        return out;
      };

      window.findHeaderElements = () => {
        const ctx = document.getElementById("c").getContext("2d");
        // Header is y=0 to y=76
        // Sample at y=38 (middle of header)
        const row = [];
        for (let x = 260; x < 1440; x += 5) {
          const p = ctx.getImageData(x, 38, 1, 1).data;
          row.push({ x, rgb: [p[0], p[1], p[2]] });
        }
        return row;
      };

      window.findSidebarElements = () => {
        const ctx = document.getElementById("c").getContext("2d");
        // Sample sidebar vertically at x=30 (where nav icons are)
        const col = [];
        for (let y = 0; y < 800; y += 5) {
          const p = ctx.getImageData(30, y, 1, 1).data;
          col.push({ y, rgb: [p[0], p[1], p[2]] });
        }
        return col;
      };
    </script></body></html>
  `;

  await client.send("Page.navigate", { url: "about:blank" });
  await client.send("Page.setDocumentContent", {
    frameId: (await client.send("Page.getFrameTree")).frameTree.frame.id,
    html,
  });

  await client.send("Runtime.evaluate", { expression: "window.loaded", awaitPromise: true });

  // 1. KPI cards bounds at y=350 (middle of KPI cards)
  const kpiBounds = await client.send("Runtime.evaluate", {
    expression: "window.findCardBounds(350)",
    returnByValue: true,
  });
  console.log("KPI Cards at y=350:", kpiBounds.result.value);

  // 2. Middle cards bounds at y=600 (middle of Revenue Overview & Property Portfolio)
  const middleBounds = await client.send("Runtime.evaluate", {
    expression: "window.findCardBounds(600)",
    returnByValue: true,
  });
  console.log("\nMiddle Cards at y=600:", middleBounds.result.value);

  // 3. Guest activity card bounds at y=1000
  const guestBounds = await client.send("Runtime.evaluate", {
    expression: "window.findCardBounds(1000)",
    returnByValue: true,
  });
  console.log("\nGuest Activity Card at y=1000:", guestBounds.result.value);

  // 4. Recent bookings card bounds at y=1250
  const bookingBounds = await client.send("Runtime.evaluate", {
    expression: "window.findCardBounds(1250)",
    returnByValue: true,
  });
  console.log("\nRecent Bookings Card at y=1250:", bookingBounds.result.value);

  client.close();
  chromeProcess.kill();
}
run().catch(console.error);
