/**
 * 浏览器端到端测试公共工具（零第三方依赖，只用 Node 内置模块）。
 *
 * 提供：
 * - 浏览器定位（E2E_BROWSER > 平台默认路径 > PATH）
 * - 空闲端口 / 启动项目 server.mjs / 无头浏览器 / CDP 客户端
 * - 页面求值、轮询、断言记录、PNG 解码与像素比较
 * - 临时目录、浏览器与 server 进程的统一清理
 *
 * 视觉回归基线目录：scripts/e2e-baselines/
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const isWindows = process.platform === "win32";
export const baselineDir = join(root, "scripts", "e2e-baselines");

/* ------------------------------------------------------------------ */
/* 通用小工具                                                         */
/* ------------------------------------------------------------------ */

export function brief(value, limit = 400) {
  let text;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value);
  } catch {
    text = String(value);
  }
  if (text == null) text = String(value);
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function skip(reason) {
  console.log(`SKIP 浏览器端到端：${reason}`);
  console.log("SKIP 未执行浏览器断言（退出码 2，由 scripts/check.mjs 视为跳过，不算失败）。");
  process.exit(2);
}

function getFreePort() {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", rejectPort);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolvePort(address.port));
    });
  });
}

/* ------------------------------------------------------------------ */
/* 浏览器定位                                                         */
/* ------------------------------------------------------------------ */

function executableCandidates() {
  const candidates = [];
  const explicit = process.env.E2E_BROWSER?.trim();
  if (explicit) {
    candidates.push(explicit);
    if (!existsSync(explicit)) {
      console.warn(`注意：E2E_BROWSER=${explicit} 不存在，继续查找默认浏览器。`);
    }
  }
  if (isWindows) {
    const programFiles = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean);
    for (const base of programFiles) {
      candidates.push(join(base, "Microsoft", "Edge", "Application", "msedge.exe"));
      candidates.push(join(base, "Google", "Chrome", "Application", "chrome.exe"));
    }
    if (process.env.LOCALAPPDATA) {
      candidates.push(join(process.env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe"));
      candidates.push(join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    candidates.push("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
    candidates.push("/Applications/Chromium.app/Contents/MacOS/Chromium");
  }
  return candidates;
}

function browserFromPath() {
  const locator = isWindows ? "where" : "which";
  const names = isWindows
    ? ["msedge.exe", "chrome.exe", "chromium.exe"]
    : ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "microsoft-edge", "msedge"];
  for (const name of names) {
    const result = spawnSync(locator, [name], { encoding: "utf8", windowsHide: true });
    if (result.error || result.status !== 0) continue;
    const firstMatch = String(result.stdout ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (firstMatch && existsSync(firstMatch)) return firstMatch;
  }
  return null;
}

export function findBrowser() {
  for (const candidate of executableCandidates()) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return browserFromPath();
}

/* ------------------------------------------------------------------ */
/* CDP 客户端                                                         */
/* ------------------------------------------------------------------ */

export class CdpClient {
  constructor(webSocketUrl) {
    this.socket = new WebSocket(webSocketUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
        else entry.resolve(message.result);
        return;
      }
      for (const handler of this.listeners.get(message.method) ?? []) {
        handler(message.params);
      }
    };
  }

  async open() {
    if (this.socket.readyState === WebSocket.OPEN) return;
    await new Promise((resolveOpen, rejectOpen) => {
      this.socket.onopen = resolveOpen;
      this.socket.onerror = () => rejectOpen(new Error("CDP WebSocket 连接失败"));
    });
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolveSend, rejectSend) => {
      this.pending.set(id, { resolve: resolveSend, reject: rejectSend });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, handler) {
    const list = this.listeners.get(method) ?? [];
    list.push(handler);
    this.listeners.set(method, list);
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (result.exceptionDetails) {
      const description =
        result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        "页面求值异常";
      throw new Error(description);
    }
    return result.result?.value;
  }

  close() {
    try {
      this.socket.close();
    } catch {
      // 忽略关闭异常。
    }
  }
}

/* ------------------------------------------------------------------ */
/* PNG 解码 / 像素比较                                                */
/* ------------------------------------------------------------------ */

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

function paethPredictor(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  if (distanceUp <= distanceUpLeft) return up;
  return upLeft;
}

/** 轻量 PNG 解码：支持 8-bit / 非交错 / colorType 0/2/4/6，输出 RGBA。 */
export function decodePng(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 33) {
    throw new Error("不是有效的 PNG（内容过短）");
  }
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error("不是有效的 PNG（签名不匹配）");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) throw new Error("PNG 数据块不完整");
    const data = buffer.subarray(dataStart, dataEnd);
    offset = dataEnd + 4; // 跳过 CRC
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
  }
  if (!width || !height) throw new Error("PNG 缺少 IHDR");
  if (bitDepth !== 8) throw new Error(`暂不支持 bitDepth=${bitDepth} 的 PNG`);
  if (interlace !== 0) throw new Error("暂不支持交错（interlace）PNG");
  const channels = PNG_CHANNELS[colorType];
  if (!channels) throw new Error(`暂不支持 colorType=${colorType} 的 PNG`);
  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error("PNG 像素数据长度不符");
  const rgba = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filterType = raw[rowStart];
    const line = raw.subarray(rowStart + 1, rowStart + 1 + stride);
    const current = Buffer.alloc(stride);
    for (let index = 0; index < stride; index += 1) {
      const left = index >= channels ? current[index - channels] : 0;
      const up = previous[index];
      const upLeft = index >= channels ? previous[index - channels] : 0;
      let value = line[index];
      switch (filterType) {
        case 0:
          break;
        case 1:
          value += left;
          break;
        case 2:
          value += up;
          break;
        case 3:
          value += (left + up) >> 1;
          break;
        case 4:
          value += paethPredictor(left, up, upLeft);
          break;
        default:
          throw new Error(`PNG 过滤器类型非法：${filterType}`);
      }
      current[index] = value & 0xff;
    }
    const rgbaStart = y * width * 4;
    if (channels === 4) {
      current.copy(rgba, rgbaStart);
    } else if (channels === 3) {
      for (let x = 0; x < width; x += 1) {
        rgba[rgbaStart + x * 4] = current[x * 3];
        rgba[rgbaStart + x * 4 + 1] = current[x * 3 + 1];
        rgba[rgbaStart + x * 4 + 2] = current[x * 3 + 2];
        rgba[rgbaStart + x * 4 + 3] = 255;
      }
    } else if (channels === 1) {
      for (let x = 0; x < width; x += 1) {
        const gray = current[x];
        rgba[rgbaStart + x * 4] = gray;
        rgba[rgbaStart + x * 4 + 1] = gray;
        rgba[rgbaStart + x * 4 + 2] = gray;
        rgba[rgbaStart + x * 4 + 3] = 255;
      }
    } else {
      for (let x = 0; x < width; x += 1) {
        const gray = current[x * 2];
        rgba[rgbaStart + x * 4] = gray;
        rgba[rgbaStart + x * 4 + 1] = gray;
        rgba[rgbaStart + x * 4 + 2] = gray;
        rgba[rgbaStart + x * 4 + 3] = current[x * 2 + 1];
      }
    }
    previous = current;
  }
  return { width, height, data: rgba, colorType };
}

/** 像素比较：单通道差值 > tolerance 视为差异像素；差异占比 < 0.5% 视为通过。 */
export function comparePng(baselineBuffer, actualBuffer, { tolerance = 8 } = {}) {
  const baseline = decodePng(baselineBuffer);
  const actual = decodePng(actualBuffer);
  if (baseline.width !== actual.width || baseline.height !== actual.height) {
    return {
      ok: false,
      reason: `尺寸变化（基线 ${baseline.width}x${baseline.height}，本次 ${actual.width}x${actual.height}）`,
      diffPixels: null,
      totalPixels: 0,
      ratio: 1,
      width: actual.width,
      height: actual.height
    };
  }
  const totalPixels = baseline.width * baseline.height;
  let diffPixels = 0;
  for (let index = 0; index < totalPixels; index += 1) {
    const offset = index * 4;
    const delta = Math.max(
      Math.abs(baseline.data[offset] - actual.data[offset]),
      Math.abs(baseline.data[offset + 1] - actual.data[offset + 1]),
      Math.abs(baseline.data[offset + 2] - actual.data[offset + 2]),
      Math.abs(baseline.data[offset + 3] - actual.data[offset + 3])
    );
    if (delta > tolerance) diffPixels += 1;
  }
  const ratio = diffPixels / totalPixels;
  return {
    ok: ratio < 0.005,
    reason: ratio < 0.005 ? "" : "差异像素占比 ≥ 0.5%",
    diffPixels,
    totalPixels,
    ratio,
    width: actual.width,
    height: actual.height
  };
}

/* ------------------------------------------------------------------ */
/* 页面求值 / 轮询（主页面与隔离页面共用）                              */
/* ------------------------------------------------------------------ */

/** 在页面里执行一个「只依赖 DOM、不引用 Node 变量」的函数。 */
export async function evaluatePageCall(cdpClient, pageFunction, args = []) {
  const callArgs = args.map((arg) => JSON.stringify(arg)).join(",");
  return cdpClient.evaluate(`(${pageFunction.toString()})(${callArgs})`);
}

export async function pollPageCall(
  runFn,
  pageFunction,
  args,
  predicate,
  { timeout = 10000, interval = 200, label = "条件" } = {}
) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    try {
      last = await runFn(pageFunction, ...args);
      if (predicate(last)) return last;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await sleep(interval);
  }
  throw new Error(`等待超时（${label}）：${brief(last)}`);
}

/** 首页/深链页面是否已完成 app 初始化渲染（10 篇讨论 + 8 条热搜）。 */
export function pageAppReadySnapshot() {
  return {
    ready: document.readyState,
    cards: document.querySelectorAll("#feedList [data-post-card]").length,
    hots: document.querySelectorAll("#hotList .hot-item").length
  };
}

export function appReadyPredicate(state) {
  return state.ready === "complete" && state.cards === 10 && state.hots === 8;
}

/* ------------------------------------------------------------------ */
/* 端到端上下文：服务端 + 浏览器 + CDP + 断言                          */
/* ------------------------------------------------------------------ */

export class E2EContext {
  constructor() {
    this.checks = [];
    this.pageErrors = [];
    this.cdp = null;
    this.serverChild = null;
    this.serverLog = "";
    this.browserChild = null;
    this.browserWsUrl = null;
    this.tempDir = null;
    this.httpPort = null;
    this.debugPort = null;
    this.browserPath = null;
    this.baselineDir = baselineDir;
  }

  /* ---------- 断言 ---------- */

  check(label, ok, detail = "") {
    this.checks.push({ label, ok: Boolean(ok), detail });
    const suffix = detail ? `：${detail}` : "";
    console.log(`${ok ? "PASS" : "FAIL"} ${label}${suffix}`);
  }

  report() {
    const passed = this.checks.filter((item) => item.ok).length;
    const failed = this.checks.length - passed;
    console.log("\n== 浏览器端到端结果 ==");
    console.log(`断言 ${this.checks.length} 条：${passed} PASS / ${failed} FAIL`);
    if (failed) {
      console.log("失败明细：");
      for (const item of this.checks) {
        if (!item.ok) console.log(`  - ${item.label}${item.detail ? `（${item.detail}）` : ""}`);
      }
    }
    return failed === 0 ? 0 : 1;
  }

  sleep(ms) {
    return sleep(ms);
  }

  /* ---------- 页面求值 / 轮询 ---------- */

  async run(pageFunction, ...args) {
    return evaluatePageCall(this.cdp, pageFunction, args);
  }

  async poll(pageFunction, args, predicate, options = {}) {
    return pollPageCall(this.run.bind(this), pageFunction, args, predicate, options);
  }

  /* ---------- 演示服务 ---------- */

  serverBase() {
    return `http://127.0.0.1:${this.httpPort}`;
  }

  async startServer() {
    this.httpPort = await getFreePort();
    this.debugPort = await getFreePort();
    // 与 test/server.test.mjs 一致：固定演示适配器、清掉可能污染结果的外部 Agent 环境变量，
    // 并确保 DEMO_PERSIST 不生效（不向仓库写 server/demo-state.json）。
    const env = { ...process.env, PORT: String(this.httpPort), AGENT_MODE: "demo" };
    delete env.AGENT_PYTHON;
    delete env.AGENT_WEBHOOK_URL;
    delete env.DEMO_PERSIST;
    delete env.OPENAI_API_KEY;

    const options = { cwd: root, env };
    const serverPath = join(root, "server.mjs");
    try {
      this.serverChild = spawn(process.execPath, [serverPath], {
        ...options,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      if (error?.code !== "EPERM") throw error;
      // 受限沙箱里 Node 可能不允许管道 stdio；退回 ignore，仍可轮询 /api/health 确认启动。
      this.serverChild = spawn(process.execPath, [serverPath], { ...options, stdio: "ignore" });
    }
    const appendLog = (chunk) => {
      this.serverLog = `${this.serverLog}${chunk}`.slice(-4000);
    };
    this.serverChild.stdout?.on("data", appendLog);
    this.serverChild.stderr?.on("data", appendLog);
    this.serverChild.on("error", (error) => {
      this.serverLog += `\n[spawn error] ${error.message}`;
    });
    const health = await this.waitForServer();
    console.log(`演示服务：${this.serverBase()}（mode=${health.mode ?? "unknown"}）`);
    return health;
  }

  async waitForServer() {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (this.serverChild.exitCode !== null) {
        throw new Error(
          `server.mjs 提前退出（exit ${this.serverChild.exitCode}）：${this.serverLog || "无输出"}`
        );
      }
      try {
        const response = await fetch(`${this.serverBase()}/api/health`, { cache: "no-store" });
        if (response.ok) {
          const body = await response.json();
          if (body?.ok) return body;
        }
      } catch {
        // 端口尚未开始监听，继续等待。
      }
      await sleep(120);
    }
    throw new Error(`server.mjs 未在 15 秒内就绪：${this.serverLog || "无输出"}`);
  }

  async requestJson(url, init) {
    const response = await fetch(url, init);
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status, body };
  }

  /* ---------- 辅助 server（令牌模式等在另一端口启动临时 server） ---------- */

  /** 启动一个额外的项目 server（如 DEMO_TOKEN=secret），返回句柄；调用方负责 stopAuxServer。 */
  async startAuxServer(extraEnv = {}) {
    const port = await getFreePort();
    const env = { ...process.env, PORT: String(port), AGENT_MODE: "demo", ...extraEnv };
    delete env.AGENT_PYTHON;
    delete env.AGENT_WEBHOOK_URL;
    delete env.DEMO_PERSIST;
    delete env.OPENAI_API_KEY;
    const child = spawn(process.execPath, [join(root, "server.mjs")], {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let log = "";
    const append = (chunk) => {
      log = `${log}${chunk}`.slice(-3000);
    };
    child.stdout?.on("data", append);
    child.stderr?.on("data", append);
    child.on("error", (error) => {
      log += `\n[spawn error] ${error.message}`;
    });
    const base = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`辅助 server 提前退出（exit ${child.exitCode}）：${log || "无输出"}`);
      }
      try {
        const response = await fetch(`${base}/api/health`, { cache: "no-store" });
        if (response.ok) {
          const body = await response.json();
          if (body?.ok) return { child, port, base, log: () => log };
        }
      } catch {
        // 端口尚未就绪。
      }
      await sleep(120);
    }
    await this.stopProcess(child);
    throw new Error(`辅助 server 未在 15 秒内就绪：${log || "无输出"}`);
  }

  async stopAuxServer(handle) {
    if (!handle) return;
    await this.stopProcess(handle.child);
  }

  /* ---------- 隔离页面（不影响主页面状态与错误收集） ---------- */

  /** 通过 CDP 打开一个独立标签页，返回精简 session（run/poll/close）。 */
  async openIsolatedPage(url) {
    const created = await fetch(
      `http://127.0.0.1:${this.debugPort}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" }
    );
    if (!created.ok) throw new Error(`无法创建隔离页面目标（HTTP ${created.status}）`);
    const target = await created.json();
    const pageCdp = new CdpClient(target.webSocketDebuggerUrl);
    await pageCdp.open();
    await pageCdp.send("Page.enable");
    await pageCdp.send("Runtime.enable");
    try {
      await pageCdp.send("Log.enable");
    } catch {
      // Log 域不可用时忽略。
    }
    const session = {
      cdp: pageCdp,
      targetId: target.id,
      run: (pageFunction, ...args) => evaluatePageCall(pageCdp, pageFunction, args),
      poll: (pageFunction, args, predicate, options = {}) =>
        pollPageCall(session.run, pageFunction, args, predicate, options),
      async close() {
        try {
          await pageCdp.send("Page.close");
        } catch {
          // 页面可能已关闭。
        }
        pageCdp.close();
      }
    };
    await pageCdp.send("Page.navigate", { url });
    return session;
  }

  /* ---------- 浏览器 / CDP ---------- */

  async startBrowser() {
    if (!this.browserPath) throw new Error("未设置浏览器路径");
    this.tempDir = mkdtempSync(join(tmpdir(), "liu-kanshan-e2e-"));
    const profileDir = join(this.tempDir, "browser-profile");
    const args = [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--force-device-scale-factor=1",
      `--remote-debugging-port=${this.debugPort}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1440,1000",
      "about:blank"
    ];
    try {
      this.browserChild = spawn(this.browserPath, args, { stdio: "ignore", windowsHide: true });
    } catch (error) {
      throw new Error(`无法启动浏览器（${this.browserPath}）：${error.message}`);
    }
    this.browserChild.on("error", () => {
      // 启动失败会由下面的调试端口轮询统一报错；这里只避免未处理的 error 事件。
    });

    const version = await this.waitForBrowser();
    this.browserWsUrl = version.webSocketDebuggerUrl ?? null;
    const target = await this.createPageTarget();
    if (!target?.webSocketDebuggerUrl) throw new Error("CDP 页面目标缺少 webSocketDebuggerUrl");

    this.cdp = new CdpClient(target.webSocketDebuggerUrl);
    await this.cdp.open();
    await this.cdp.send("Page.enable");
    await this.cdp.send("Runtime.enable");
    try {
      await this.cdp.send("Log.enable");
    } catch {
      console.warn("注意：Log 域不可用，只监听 Runtime.exceptionThrown。");
    }
    this.cdp.on("Runtime.exceptionThrown", (params) => {
      const description =
        params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? "unknown";
      this.pageErrors.push(`JS 异常：${brief(description, 300)}`);
    });
    this.cdp.on("Log.entryAdded", (params) => {
      if (params.entry?.level === "error") {
        this.pageErrors.push(`控制台错误：${brief(params.entry.text, 300)}`);
      }
    });
  }

  async waitForBrowser() {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (this.browserChild.exitCode !== null) {
        throw new Error(
          `浏览器提前退出（exit ${this.browserChild.exitCode}）；没有 GPU 的 Windows 环境可尝试设置 E2E_BROWSER 指向 Chrome。`
        );
      }
      try {
        const response = await fetch(`http://127.0.0.1:${this.debugPort}/json/version`, {
          cache: "no-store"
        });
        if (response.ok) return await response.json();
      } catch {
        // 调试端口尚未就绪。
      }
      await sleep(200);
    }
    throw new Error("浏览器未在 20 秒内开放 CDP 调试端口");
  }

  async createPageTarget() {
    try {
      const response = await fetch(`http://127.0.0.1:${this.debugPort}/json/list`, {
        cache: "no-store"
      });
      if (response.ok) {
        const targets = await response.json();
        const page = Array.isArray(targets)
          ? targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl)
          : null;
        if (page) return page;
      }
    } catch {
      // 部分浏览器版本禁用 /json/list，改用 /json/new。
    }
    const created = await fetch(
      `http://127.0.0.1:${this.debugPort}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" }
    );
    if (!created.ok) throw new Error(`无法创建 CDP 页面目标（HTTP ${created.status}）`);
    return await created.json();
  }

  /* ---------- 页面操作 ---------- */

  async setViewport(width, height, mobile) {
    await this.cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile
    });
    await sleep(150);
  }

  async gotoApp() {
    await this.setViewport(1440, 1000, false);
    await this.cdp.send("Page.navigate", { url: `${this.serverBase()}/` });
    await this.poll(pageAppReadySnapshot, [], appReadyPredicate, {
      timeout: 20000,
      interval: 200,
      label: "首页渲染 10 篇讨论 / 8 条热搜"
    });
    await sleep(250);
  }

  async reload() {
    await this.cdp.send("Page.reload", { ignoreCache: true });
    await sleep(150);
  }

  /** 截取页面元素的 PNG（Page.captureScreenshot + clip，scale=1）。 */
  async captureElement(selector) {
    const rect = await this.run((selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const bounds = element.getBoundingClientRect();
      return {
        x: bounds.left + window.scrollX,
        y: bounds.top + window.scrollY,
        width: bounds.width,
        height: bounds.height
      };
    }, selector);
    if (!rect) throw new Error(`找不到截图元素：${selector}`);
    if (rect.width < 4 || rect.height < 4) {
      throw new Error(`截图元素尺寸过小：${selector}（${rect.width}x${rect.height}）`);
    }
    const result = await this.cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        scale: 1
      }
    });
    return Buffer.from(result.data, "base64");
  }

  /* ---------- 清理 ---------- */

  async stopProcess(child) {
    if (!child || child.exitCode !== null) return;
    const exited = new Promise((resolveExit) => {
      child.once("exit", resolveExit);
    });
    try {
      child.kill("SIGTERM");
    } catch {
      // 进程可能已经退出。
    }
    await Promise.race([exited, sleep(2000)]);
    if (child.exitCode !== null) return;
    if (isWindows) {
      try {
        spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true
        });
      } catch {
        // 忽略 taskkill 失败（进程可能刚好退出）。
      }
    } else {
      try {
        child.kill("SIGKILL");
      } catch {
        // 忽略。
      }
    }
    await Promise.race([exited, sleep(2000)]);
  }

  async requestBrowserClose() {
    if (!this.browserWsUrl) return;
    let socket = null;
    try {
      socket = new WebSocket(this.browserWsUrl);
      await new Promise((resolveOpen, rejectOpen) => {
        const timer = setTimeout(() => rejectOpen(new Error("timeout")), 3000);
        socket.onopen = () => {
          clearTimeout(timer);
          resolveOpen();
        };
        socket.onerror = () => {
          clearTimeout(timer);
          rejectOpen(new Error("browser ws error"));
        };
      });
      socket.send(JSON.stringify({ id: 1, method: "Browser.close" }));
      await sleep(800);
    } catch {
      // 浏览器可能已经退出，交给 stopProcess 兜底。
    } finally {
      try {
        socket?.close();
      } catch {
        // 忽略。
      }
    }
  }

  async cleanup() {
    if (this.cdp) {
      this.cdp.close();
      this.cdp = null;
    }
    await this.requestBrowserClose();
    await this.stopProcess(this.browserChild);
    this.browserChild = null;
    await this.stopProcess(this.serverChild);
    this.serverChild = null;
    if (this.tempDir) {
      let removed = false;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        try {
          rmSync(this.tempDir, { recursive: true, force: true });
          removed = true;
          break;
        } catch {
          await sleep(250);
        }
      }
      if (!removed) console.warn(`注意：临时目录未能完全清理：${this.tempDir}`);
      this.tempDir = null;
    }
  }
}

/* ------------------------------------------------------------------ */
/* 视觉基线读写                                                       */
/* ------------------------------------------------------------------ */

export function readBaseline(fileName) {
  return readFileSync(join(baselineDir, fileName));
}

export function writeBaseline(fileName, buffer) {
  mkdirSync(baselineDir, { recursive: true });
  const target = join(baselineDir, fileName);
  writeFileSync(target, buffer);
  return target;
}
