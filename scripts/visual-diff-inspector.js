const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const http = require("http");

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9222;

const REF_IMG = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba/yatra-dashboard-populated.png";
const RENDERED_IMG = "/Users/deepanshtyagi/.gemini/antigravity/brain/902807df-dbd0-4acc-b358-65f60549c8ba/owner-dashboard-1440.png";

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
    ["--headless=new", `--remote-debugging-port=${PORT}`, "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/chrome-vdiff", "about:blank"],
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

  const b64Ref = fs.readFileSync(REF_IMG).toString("base64");
  const b64Rend = fs.readFileSync(RENDERED_IMG).toString("base64");

  const html = `
    <!DOCTYPE html>
    <html><body>
      <canvas id="cRef"></canvas>
      <canvas id="cRend"></canvas>
      <canvas id="cDiff"></canvas>
      <script>
        const imgRef = new Image();
        const imgRend = new Image();
        imgRef.src = "data:image/png;base64,${b64Ref}";
        imgRend.src = "data:image/png;base64,${b64Rend}";

        window.ready = Promise.all([
          new Promise(r => imgRef.onload = r),
          new Promise(r => imgRend.onload = r),
        ]).then(() => {
          const cRef = document.getElementById("cRef");
          cRef.width = imgRef.width; cRef.height = imgRef.height;
          cRef.getContext("2d").drawImage(imgRef, 0, 0);

          const cRend = document.getElementById("cRend");
          cRend.width = imgRend.width; cRend.height = imgRend.height;
          cRend.getContext("2d").drawImage(imgRend, 0, 0);

          return {
            ref: { w: imgRef.width, h: imgRef.height },
            rend: { w: imgRend.width, h: imgRend.height },
          };
        });

        window.compareSections = () => {
          const cRef = document.getElementById("cRef");
          const cRend = document.getElementById("cRend");
          const ctxRef = cRef.getContext("2d");
          const ctxRend = cRend.getContext("2d");

          const w = 1440;
          // Sections to inspect vertically
          const sections = [
            { name: "Header (y: 0-76)", y1: 0, y2: 76 },
            { name: "Padding below header (y: 76-104)", y1: 76, y2: 104 },
            { name: "Welcome Banner (y: 104-264)", y1: 104, y2: 264 },
            { name: "Gap below banner (y: 264-288)", y1: 264, y2: 288 },
            { name: "KPI Cards (y: 288-488)", y1: 288, y2: 488 },
            { name: "Gap below KPIs (y: 488-512)", y1: 488, y2: 512 },
            { name: "Middle Section (y: 512-904)", y1: 512, y2: 904 },
            { name: "Gap below Middle (y: 904-928)", y1: 904, y2: 928 },
            { name: "Guest Activity (y: 928-1112)", y1: 928, y2: 1112 },
            { name: "Gap below Guest (y: 1112-1136)", y1: 1112, y2: 1136 },
            { name: "Recent Bookings (y: 1136-1384)", y1: 1136, y2: 1384 },
          ];

          const report = [];

          for (const sec of sections) {
            // Sample sidebar (x: 0-260) vs main (x: 260-1440)
            const refMainData = ctxRef.getImageData(260, sec.y1, 1180, sec.y2 - sec.y1).data;
            const rendH = Math.min(sec.y2, cRend.height) - Math.min(sec.y1, cRend.height);
            let rendMainData = null;
            if (rendH > 0) {
              rendMainData = ctxRend.getImageData(260, sec.y1, 1180, rendH).data;
            }

            // Sample key points in reference:
            // 1. Left card boundary in ref
            // 2. Right card boundary in ref
            let refCardLeft = 0;
            let refCardRight = 0;
            const midY = Math.floor((sec.y1 + sec.y2) / 2);

            for (let x = 260; x < 1440; x++) {
              const p = ctxRef.getImageData(x, midY, 1, 1).data;
              const isBg = (p[0] === 248 && p[1] === 250 && p[2] === 252); // #f8fafc
              if (!isBg && !refCardLeft) refCardLeft = x;
              if (refCardLeft && isBg && !refCardRight) refCardRight = x;
            }

            // Same for rendered
            let rendCardLeft = 0;
            let rendCardRight = 0;
            if (midY < cRend.height) {
              for (let x = 260; x < 1440; x++) {
                const p = ctxRend.getImageData(x, midY, 1, 1).data;
                const isBg = (p[0] === 248 && p[1] === 250 && p[2] === 252);
                if (!isBg && !rendCardLeft) rendCardLeft = x;
                if (rendCardLeft && isBg && !rendCardRight) rendCardRight = x;
              }
            }

            report.push({
              section: sec.name,
              midY,
              ref: { cardLeft: refCardLeft, cardRight: refCardRight, width: refCardRight - refCardLeft },
              rend: { cardLeft: rendCardLeft, cardRight: rendCardRight, width: rendCardRight - rendCardLeft },
              leftMatch: refCardLeft === rendCardLeft,
              rightMatch: refCardRight === rendCardRight,
            });
          }

          return report;
        };
      </script>
    </body></html>
  `;

  await client.send("Page.navigate", { url: "about:blank" });
  await client.send("Page.setDocumentContent", {
    frameId: (await client.send("Page.getFrameTree")).frameTree.frame.id,
    html,
  });

  const ready = await client.send("Runtime.evaluate", { expression: "window.ready", awaitPromise: true });
  console.log("Image sizes:", ready.result.value);

  const report = await client.send("Runtime.evaluate", { expression: "window.compareSections()", returnByValue: true });
  console.log("Sections comparison report:");
  console.log(JSON.stringify(report.result.value, null, 2));

  client.close();
  chromeProcess.kill();
}
run().catch(console.error);
