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
    ["--headless=new", `--remote-debugging-port=${PORT}`, "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/chrome-sampler", "about:blank"],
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
      window.sampleRow = (y, step = 20) => {
        const ctx = document.getElementById("c").getContext("2d");
        const out = [];
        for (let x = 0; x < img.width; x += step) {
          const p = ctx.getImageData(x, y, 1, 1).data;
          out.push({ x, hex: "#" + [p[0], p[1], p[2]].map(v => v.toString(16).padStart(2, "0")).join("") });
        }
        return out;
      };
      window.sampleCol = (x, step = 20) => {
        const ctx = document.getElementById("c").getContext("2d");
        const out = [];
        for (let y = 0; y < img.height; y += step) {
          const p = ctx.getImageData(x, y, 1, 1).data;
          out.push({ y, hex: "#" + [p[0], p[1], p[2]].map(v => v.toString(16).padStart(2, "0")).join("") });
        }
        return out;
      };
    </script></body></html>
  `;

  await client.send("Page.navigate", { url: "about:blank" });
  await client.send("Page.setDocumentContent", {
    frameId: (await client.send("Page.getFrameTree")).frameTree.frame.id,
    html,
  });

  await client.send("Runtime.evaluate", { expression: "window.loaded", awaitPromise: true });

  // Sample row y=200 (across sidebar and main content)
  const row200 = await client.send("Runtime.evaluate", {
    expression: "window.sampleRow(200, 10)",
    returnByValue: true,
  });
  console.log("Row y=200 transitions:");
  const rData = row200.result.value;
  for (let i = 0; i < rData.length - 1; i++) {
    if (rData[i].hex !== rData[i+1].hex) {
      console.log(`  x=${rData[i].x} (${rData[i].hex}) -> x=${rData[i+1].x} (${rData[i+1].hex})`);
    }
  }

  // Sample column x=500 (vertically through main content)
  const col500 = await client.send("Runtime.evaluate", {
    expression: "window.sampleCol(500, 15)",
    returnByValue: true,
  });
  console.log("\nCol x=500 transitions:");
  const cData = col500.result.value;
  for (let i = 0; i < cData.length - 1; i++) {
    if (cData[i].hex !== cData[i+1].hex) {
      console.log(`  y=${cData[i].y} (${cData[i].hex}) -> y=${cData[i+1].y} (${cData[i+1].hex})`);
    }
  }

  client.close();
  chromeProcess.kill();
}
run().catch(console.error);
