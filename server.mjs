import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { act, adapterInfo } from "./server/agent-adapter.mjs";
import { cloneSeedState } from "./server/demo-data.mjs";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const port = Number(process.env.PORT || 4173);

// 共享演示状态：多标签页/多端通过 /api/state 与 SSE 同步；rev 每次写入单调递增。
// DEMO_PERSIST=1 时额外把 { rev, state } 写入 server/demo-state.json，跨进程重启恢复。
const stateFile = fileURLToPath(new URL("./server/demo-state.json", import.meta.url));
const stateTempFile = `${stateFile}.tmp`;
const persistEnabled = process.env.DEMO_PERSIST === "1";
const sharedState = { rev: 0, state: null };

// 可选演示令牌：DEMO_TOKEN 非空时，/api/state* 与 /api/agent/act 必须带令牌
// （请求头 X-Demo-Token 或 query 参数 token；SSE EventSource 用 query）。
// /api/health、/api/bootstrap 和静态文件始终免令牌。
const demoToken = String(process.env.DEMO_TOKEN ?? "").trim();
const tokenEnabled = demoToken.length > 0;

// 可选限流：DEMO_RATE_LIMIT=次数/秒（如 20/10 表示 10 秒 20 次）；
// 未设置、格式不对或 0 时关闭。按客户端 IP 做固定窗口计数。
function parseRateLimit(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!match) return null;
  const limit = Number(match[1]);
  const seconds = Number(match[2]);
  if (!Number.isInteger(limit) || !Number.isInteger(seconds)) return null;
  if (limit <= 0 || seconds <= 0) return null;
  return { limit, windowMs: seconds * 1000 };
}

const rateLimit = parseRateLimit(process.env.DEMO_RATE_LIMIT);
const rateBuckets = new Map();
let lastRateSweep = 0;

// 所有响应统一附加的安全头（含静态文件、SSE、错误响应）。
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; script-src 'self'; " +
    "style-src 'self' 'unsafe-inline'; connect-src 'self'; " +
    "base-uri 'none'; form-action 'self'"
};

// SSE：GET /api/state/stream 的在线客户端集合与 15 秒心跳。
const SSE_HEARTBEAT_MS = 15_000;
const sseClients = new Set();
let sseHeartbeatTimer = null;

function isStateApiPath(pathname) {
  return pathname === "/api/state" || pathname.startsWith("/api/state/");
}

function requiresDemoToken(pathname) {
  return isStateApiPath(pathname) || pathname === "/api/agent/act";
}

function applySecurityHeaders(response) {
  for (const [name, value] of Object.entries(securityHeaders)) {
    response.setHeader(name, value);
  }
}

function tokenFromRequest(request, url) {
  const header = request.headers["x-demo-token"];
  if (typeof header === "string" && header.length) return header;
  return url.searchParams.get("token") ?? "";
}

function isTokenAuthorized(request, url) {
  if (!tokenEnabled) return true;
  const provided = Buffer.from(String(tokenFromRequest(request, url)));
  const expected = Buffer.from(demoToken);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function sweepRateBuckets(now) {
  const due = now - lastRateSweep >= rateLimit.windowMs;
  // 极端情况下（大量不同 IP）也强制清理，避免 Map 无限增长。
  const tooLarge = rateBuckets.size > 10_000;
  if (!due && !tooLarge) return;
  lastRateSweep = now;
  for (const [key, bucket] of rateBuckets) {
    if (now - bucket.windowStart >= rateLimit.windowMs) rateBuckets.delete(key);
  }
  if (rateBuckets.size > 10_000) rateBuckets.clear();
}

/** 返回 null 表示放行；返回 { retryAfter } 表示超限（秒）。 */
function checkRateLimit(request) {
  if (!rateLimit) return null;
  const now = Date.now();
  sweepRateBuckets(now);
  const ip = request.socket?.remoteAddress ?? "unknown";
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.windowStart >= rateLimit.windowMs) {
    bucket = { windowStart: now, count: 0 };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (bucket.count > rateLimit.limit) {
    const retryAfter = Math.max(
      1,
      Math.ceil((bucket.windowStart + rateLimit.windowMs - now) / 1000)
    );
    return { retryAfter };
  }
  return null;
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidSharedState(value) {
  return isPlainObject(value) && Array.isArray(value.posts) && Array.isArray(value.history);
}

function stopSseHeartbeat() {
  if (!sseHeartbeatTimer) return;
  clearInterval(sseHeartbeatTimer);
  sseHeartbeatTimer = null;
}

function removeSseClient(client) {
  sseClients.delete(client);
  if (!sseClients.size) stopSseHeartbeat();
}

function writeSseFrame(client, frame) {
  const { response } = client;
  if (response.writableEnded || response.destroyed) {
    removeSseClient(client);
    return false;
  }
  try {
    response.write(frame);
    return true;
  } catch {
    // 写失败说明连接已不可用，从在线集合移除。
    removeSseClient(client);
    return false;
  }
}

function startSseHeartbeat() {
  if (sseHeartbeatTimer) return;
  sseHeartbeatTimer = setInterval(() => {
    for (const client of [...sseClients]) writeSseFrame(client, ": ping\n\n");
    if (!sseClients.size) stopSseHeartbeat();
  }, SSE_HEARTBEAT_MS);
  // 心跳定时器不阻止进程退出。
  sseHeartbeatTimer.unref?.();
}

function stateEventFrame() {
  return `event: state\ndata: ${JSON.stringify({
    rev: sharedState.rev,
    state: sharedState.state
  })}\n\n`;
}

function broadcastSharedState() {
  const frame = stateEventFrame();
  for (const client of [...sseClients]) writeSseFrame(client, frame);
}

/**
 * 保存最新状态、rev+1、按需持久化并广播给所有 SSE 客户端。
 * GET /api/state、PUT /api/state、DELETE /api/state、POST /api/state/beacon 共用。
 */
function updateSharedState(nextState) {
  sharedState.state = nextState;
  sharedState.rev += 1;
  persistSharedState();
  broadcastSharedState();
  return sharedState.rev;
}

function persistSharedState() {
  if (!persistEnabled) return;
  try {
    if (sharedState.state === null) {
      rmSync(stateFile, { force: true });
      rmSync(stateTempFile, { force: true });
      return;
    }
    // 原子写：先写同目录临时文件，再 rename 覆盖，避免写一半留下坏文件。
    writeFileSync(
      stateTempFile,
      JSON.stringify({ rev: sharedState.rev, state: sharedState.state }),
      "utf8"
    );
    try {
      renameSync(stateTempFile, stateFile);
    } catch (error) {
      // rename 失败时清理临时文件，保留旧状态文件。
      try {
        rmSync(stateTempFile, { force: true });
      } catch {
        // 清理失败不覆盖原始错误。
      }
      throw error;
    }
  } catch (error) {
    // 持久化失败不阻塞演示：内存状态仍然可用，只记录错误。
    console.error(
      "演示状态持久化失败：",
      error instanceof Error ? error.message : error
    );
  }
}

function restoreSharedState() {
  if (!persistEnabled) return;
  try {
    // 上次写入中断留下的临时文件直接清理。
    rmSync(stateTempFile, { force: true });
  } catch {
    // ignore
  }
  try {
    const parsed = JSON.parse(readFileSync(stateFile, "utf8"));
    const rev = Number(parsed?.rev);
    sharedState.rev = Number.isInteger(rev) && rev >= 0 ? rev : 0;
    sharedState.state = isPlainObject(parsed?.state) ? parsed.state : null;
  } catch {
    // 文件不存在、坏 JSON 或不可读时从空状态开始。
  }
}

restoreSharedState();

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function sendJson(response, status, body, extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2_000_000) {
      throw new Error("请求体超过 2 MB 限制");
    }
    chunks.push(chunk);
  }
  if (!chunks.length) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sanitizePath(urlPath) {
  const pathname = decodeURIComponent(new URL(urlPath, "http://localhost").pathname);
  const resolved = normalize(pathname === "/" ? "index.html" : pathname.slice(1));
  if (resolved.startsWith("..") || resolved.includes("\0")) {
    return null;
  }
  return join(root, resolved);
}

const server = createServer(async (request, response) => {
  applySecurityHeaders(response);
  try {
    const url = new URL(request.url, "http://localhost");

    // 可选令牌 + 可选限流：只作用于状态同步与 Agent 动作接口。
    if (requiresDemoToken(url.pathname)) {
      if (!isTokenAuthorized(request, url)) {
        sendJson(response, 401, { error: "需要有效的演示令牌" });
        return;
      }
      const limited = checkRateLimit(request);
      if (limited) {
        sendJson(
          response,
          429,
          { error: "请求过于频繁", retryAfter: limited.retryAfter },
          { "Retry-After": String(limited.retryAfter) }
        );
        return;
      }
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, {
        ok: true,
        mode: process.env.AGENT_MODE || "demo",
        // 可选字段：共享演示状态的当前版本号，原有字段保持不变。
        stateRev: sharedState.rev,
        adapter: adapterInfo
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/bootstrap") {
      sendJson(response, 200, {
        ok: true,
        mode: process.env.AGENT_MODE || "demo",
        adapter: adapterInfo,
        seed: cloneSeedState(),
        memory: [
          {
            id: "m1",
            postId: "p2",
            action: "comment",
            title: "城市里有哪些不起眼但很治愈的地方？",
            text: "刘看山参与过这条讨论，用户后来追问了它。"
          }
        ]
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/agent/act") {
      if (!request.headers["content-type"]?.includes("application/json")) {
        sendJson(response, 415, { error: "Content-Type 必须为 application/json" });
        return;
      }
      const body = await readJson(request);
      const result = await act(body.snapshot, body.options ?? {});
      sendJson(response, 200, result);
      return;
    }

    if (url.pathname === "/api/state/stream") {
      if (request.method !== "GET") {
        sendJson(response, 405, { error: "Method Not Allowed" });
        return;
      }
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      const client = { response };
      sseClients.add(client);
      const cleanup = () => removeSseClient(client);
      // 连接关闭或断开时从在线集合移除；写失败由 writeSseFrame 兜底清理。
      request.on("close", cleanup);
      request.on("error", cleanup);
      response.on("close", cleanup);
      response.on("error", cleanup);
      // 建连后立即推送当前状态，之后靠 PUT/DELETE/beacon 广播。
      writeSseFrame(client, stateEventFrame());
      startSseHeartbeat();
      return;
    }

    if (url.pathname === "/api/state/beacon") {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method Not Allowed" });
        return;
      }
      const contentType = String(request.headers["content-type"] ?? "").toLowerCase();
      if (
        !contentType.includes("application/json") &&
        !contentType.includes("text/plain")
      ) {
        sendJson(response, 415, {
          error: "Content-Type 必须为 application/json 或 text/plain"
        });
        return;
      }
      const body = await readJson(request);
      if (!isValidSharedState(body?.state)) {
        sendJson(response, 400, {
          error: "state 必须包含 posts 和 history 数组"
        });
        return;
      }
      const rev = updateSharedState(body.state);
      sendJson(response, 200, { ok: true, rev });
      return;
    }

    if (url.pathname === "/api/state") {
      if (request.method === "GET") {
        sendJson(response, 200, {
          ok: true,
          rev: sharedState.rev,
          state: sharedState.state
        });
        return;
      }
      if (request.method === "PUT") {
        if (!request.headers["content-type"]?.includes("application/json")) {
          sendJson(response, 415, { error: "Content-Type 必须为 application/json" });
          return;
        }
        const body = await readJson(request);
        if (!isValidSharedState(body?.state)) {
          sendJson(response, 400, {
            error: "state 必须包含 posts 和 history 数组"
          });
          return;
        }
        const rev = updateSharedState(body.state);
        sendJson(response, 200, { ok: true, rev });
        return;
      }
      if (request.method === "DELETE") {
        const rev = updateSharedState(null);
        sendJson(response, 200, {
          ok: true,
          rev,
          state: null
        });
        return;
      }
      sendJson(response, 405, { error: "Method Not Allowed" });
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { error: "Method Not Allowed" });
      return;
    }

    const filePath = sanitizePath(request.url);
    if (!filePath) {
      sendJson(response, 400, { error: "非法路径" });
      return;
    }
    const data = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    response.end(data);
  } catch (error) {
    if (error?.code === "ENOENT") {
      sendJson(response, 404, { error: "Not Found" });
      return;
    }
    sendJson(response, 500, {
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

server.listen(port, () => {
  console.log(`刘看山演示平台已启动：http://localhost:${port}`);
});
