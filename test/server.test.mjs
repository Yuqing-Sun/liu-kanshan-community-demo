import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { cloneSeedState } from "../server/demo-data.mjs";

const jsonHeaders = { "Content-Type": "application/json" };
const stateFile = fileURLToPath(new URL("../server/demo-state.json", import.meta.url));
const stateTempFile = `${stateFile}.tmp`;

async function removeStateFiles() {
  await rm(stateFile, { force: true });
  await rm(stateTempFile, { force: true });
}

function childHasExited(child) {
  // Windows 上被信号终止的子进程 exitCode 仍为 null，需要看 signalCode。
  return child.exitCode !== null || child.signalCode !== null;
}

async function stopChild(child) {
  if (!child || childHasExited(child)) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  await exited;
}

async function getFreePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

function spawnDemoServer(env) {
  const options = { cwd: process.cwd(), env };
  try {
    return spawn(process.execPath, ["server.mjs"], {
      ...options,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    if (error?.code !== "EPERM") throw error;
    // 受限沙箱里 Node 不允许通过管道创建子进程（spawn EPERM）；
    // 改用 ignore 启动真实 server.mjs，再轮询 /api/health 等它就绪。
    return spawn(process.execPath, ["server.mjs"], { ...options, stdio: "ignore" });
  }
}

async function waitForHealth(baseUrl, child, readStderr) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (childHasExited(child)) {
      throw new Error(
        `演示服务提前退出（${child.exitCode ?? child.signalCode}）：${readStderr()}`
      );
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) {
        const health = await response.json();
        if (health.ok) return health;
      }
    } catch {
      // 服务尚未开始监听，继续等待。
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`演示服务未在超时时间内启动：${baseUrl}`);
}

async function startDemoServer({ persist = false, env: envOverrides = {} } = {}) {
  const port = await getFreePort();
  const env = { ...process.env, PORT: String(port), AGENT_MODE: "demo" };
  // 测试必须使用确定性演示适配器，不能被本机真实 Agent 环境变量带跑；
  // 默认纯内存、无令牌、无限流，只有显式选项的用例才开启这些能力。
  delete env.AGENT_PYTHON;
  delete env.AGENT_WEBHOOK_URL;
  delete env.DEMO_PERSIST;
  delete env.DEMO_TOKEN;
  delete env.DEMO_RATE_LIMIT;
  Object.assign(env, envOverrides);
  if (persist) env.DEMO_PERSIST = "1";
  const child = spawnDemoServer(env);
  let stderr = "";
  child.stderr?.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(baseUrl, child, () => stderr || "无 stderr");
  } catch (error) {
    child.kill("SIGTERM");
    throw error;
  }
  return { child, baseUrl };
}

const expectedCsp =
  "default-src 'self'; img-src 'self' data:; script-src 'self'; " +
  "style-src 'self' 'unsafe-inline'; connect-src 'self'; " +
  "base-uri 'none'; form-action 'self'";

function assertSecurityHeaders(response) {
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(response.headers.get("content-security-policy"), expectedCsp);
}

async function requestJson(url, init) {
  const response = await fetch(url, init);
  return { status: response.status, body: await response.json() };
}

function readChunkWithTimeout(reader, timeoutMs) {
  if (timeoutMs <= 0) return Promise.reject(new Error("SSE 读取超时"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("SSE 读取超时")), timeoutMs);
    reader.read().then(
      (chunk) => {
        clearTimeout(timer);
        resolve(chunk);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** 逐帧读取 SSE，跳过心跳注释帧，返回 { event, data }。 */
function createSseReader(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  return {
    async nextEvent(timeoutMs = 5000) {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const separator = buffer.indexOf("\n\n");
        if (separator >= 0) {
          const frame = buffer.slice(0, separator);
          buffer = buffer.slice(separator + 2);
          const lines = frame.split("\n");
          const dataLines = lines
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart());
          if (!dataLines.length) continue;
          const eventLine = lines.find((line) => line.startsWith("event:"));
          return {
            event: eventLine ? eventLine.slice(6).trim() : "message",
            data: dataLines.join("\n")
          };
        }
        const chunk = await readChunkWithTimeout(reader, deadline - Date.now());
        if (chunk.done) throw new Error("SSE 流提前结束");
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    }
  };
}

test("HTTP 平台提供页面、健康检查、演示数据和 Agent 动作", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  context.after(() => child.kill("SIGTERM"));

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /刘看山在冲浪/);

  const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
  assert.equal(health.ok, true);
  assert.equal(health.adapter.contractVersion, "liu-agent-v1");
  assert.deepEqual(health.adapter.inputFields, ["posts", "history", "hotSearches"]);
  assert.equal(health.stateRev, 0);

  const bootstrap = await fetch(`${baseUrl}/api/bootstrap`).then((response) =>
    response.json()
  );
  assert.equal(bootstrap.seed.posts.length, 10);
  assert.equal(bootstrap.seed.history.length, 1);
  assert.equal(bootstrap.seed.hotSearches.length, 8);
  assert.equal(bootstrap.seed.posts.filter((post) => post.hotRank != null).length, 8);
  assert.equal(bootstrap.seed.topics.length, 10);

  const action = await fetch(`${baseUrl}/api/agent/act`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      snapshot: cloneSeedState(),
      options: { candidateOrder: "replies-first" }
    })
  }).then((response) => response.json());
  // 三渠道优先级：先接住 @ 刘看山的评论，而不是旧的 p2 追问。
  assert.equal(action.action.action, "reply");
  assert.equal(action.action.post_id, "p3");
  assert.equal(action.action.reply_to_id, "p3-c3");
  assert.equal(action.meta.source.channel, "mention");
  assert.equal(action.meta.source.hotRank, 5);
});

test("共享演示状态 API 支持 GET/PUT/DELETE 且 rev 单调递增", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  context.after(() => child.kill("SIGTERM"));
  const stateUrl = `${baseUrl}/api/state`;

  const initial = await requestJson(stateUrl);
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body, { ok: true, rev: 0, state: null });

  const firstState = {
    posts: [{ id: "p1", title: "共享进度" }],
    history: [{ action: "comment", post_id: "p1", comment_id: "liu-1" }]
  };
  const put = await requestJson(stateUrl, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ state: firstState })
  });
  assert.equal(put.status, 200);
  assert.deepEqual(put.body, { ok: true, rev: 1 });

  const afterPut = await requestJson(stateUrl);
  assert.deepEqual(afterPut.body, { ok: true, rev: 1, state: firstState });

  // /api/health 的可选 stateRev 跟随共享状态版本。
  const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
  assert.equal(health.stateRev, 1);

  // 连续 PUT：rev 每次 +1，GET 总是拿到最新 state。
  const revs = [];
  for (let index = 1; index <= 3; index += 1) {
    const state = {
      posts: [],
      history: [{ action: "skip", post_id: null, index }]
    };
    const result = await requestJson(stateUrl, {
      method: "PUT",
      headers: jsonHeaders,
      body: JSON.stringify({ state })
    });
    revs.push(result.body.rev);
    const latest = await requestJson(stateUrl);
    assert.deepEqual(latest.body.state, state);
  }
  assert.deepEqual(revs, [2, 3, 4]);

  const deleted = await requestJson(stateUrl, { method: "DELETE" });
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.body, { ok: true, rev: 5, state: null });

  const afterDelete = await requestJson(stateUrl);
  assert.deepEqual(afterDelete.body, { ok: true, rev: 5, state: null });

  // 其他方法维持 405 行为。
  const patched = await requestJson(stateUrl, { method: "PATCH" });
  assert.equal(patched.status, 405);
  assert.deepEqual(patched.body, { error: "Method Not Allowed" });
});

test("共享演示状态 PUT 拒绝非法 state 且不改变 rev", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  context.after(() => child.kill("SIGTERM"));
  const stateUrl = `${baseUrl}/api/state`;

  const invalidPayloads = [
    { state: { history: [] } },
    { state: { posts: [] } },
    { state: { posts: [], history: {} } },
    { state: [] },
    { state: null },
    { state: "not-an-object" },
    {}
  ];
  for (const payload of invalidPayloads) {
    const result = await requestJson(stateUrl, {
      method: "PUT",
      headers: jsonHeaders,
      body: JSON.stringify(payload)
    });
    assert.equal(result.status, 400, JSON.stringify(payload));
    assert.deepEqual(result.body, {
      error: "state 必须包含 posts 和 history 数组"
    });
  }

  // 非法请求不改变 rev，也不写入状态。
  const current = await requestJson(stateUrl);
  assert.deepEqual(current.body, { ok: true, rev: 0, state: null });

  // Content-Type 不是 JSON 时拒绝。
  const wrongType = await requestJson(stateUrl, {
    method: "PUT",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ state: { posts: [], history: [] } })
  });
  assert.equal(wrongType.status, 415);
  assert.deepEqual(wrongType.body, {
    error: "Content-Type 必须为 application/json"
  });

  const afterInvalid = await requestJson(stateUrl);
  assert.deepEqual(afterInvalid.body, { ok: true, rev: 0, state: null });
});

test("SSE /api/state/stream 推送首条状态并广播 PUT/DELETE/beacon", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  const controller = new AbortController();
  context.after(async () => {
    controller.abort();
    await stopChild(child);
  });

  const response = await fetch(`${baseUrl}/api/state/stream`, {
    signal: controller.signal,
    headers: { Accept: "text/event-stream" }
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/event-stream/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-accel-buffering"), "no");

  const sse = createSseReader(response);
  const first = await sse.nextEvent();
  assert.equal(first.event, "state");
  assert.deepEqual(JSON.parse(first.data), { rev: 0, state: null });

  const putState = { posts: [{ id: "p1", title: "SSE 同步" }], history: [] };
  const put = await requestJson(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ state: putState })
  });
  assert.equal(put.body.rev, 1);
  const second = await sse.nextEvent();
  assert.equal(second.event, "state");
  assert.deepEqual(JSON.parse(second.data), { rev: 1, state: putState });

  const deleted = await requestJson(`${baseUrl}/api/state`, { method: "DELETE" });
  assert.equal(deleted.body.rev, 2);
  const third = await sse.nextEvent();
  assert.equal(third.event, "state");
  assert.deepEqual(JSON.parse(third.data), { rev: 2, state: null });

  const beaconState = { posts: [{ id: "beacon-p1" }], history: [] };
  const beacon = await requestJson(`${baseUrl}/api/state/beacon`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ state: beaconState })
  });
  assert.equal(beacon.body.rev, 3);
  const fourth = await sse.nextEvent();
  assert.equal(fourth.event, "state");
  assert.deepEqual(JSON.parse(fourth.data), { rev: 3, state: beaconState });

  sse.cancel();
  const latest = await requestJson(`${baseUrl}/api/state`);
  assert.deepEqual(latest.body, { ok: true, rev: 3, state: beaconState });
});

test("POST /api/state/beacon 支持 text/plain 与 application/json", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  context.after(() => child.kill("SIGTERM"));
  const beaconUrl = `${baseUrl}/api/state/beacon`;

  const textState = { posts: [{ id: "beacon-p1" }], history: [] };
  const textBeacon = await requestJson(beaconUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ state: textState })
  });
  assert.equal(textBeacon.status, 200);
  assert.deepEqual(textBeacon.body, { ok: true, rev: 1 });
  const readBack = await requestJson(`${baseUrl}/api/state`);
  assert.deepEqual(readBack.body, { ok: true, rev: 1, state: textState });

  const jsonState = { posts: [], history: [{ action: "skip", post_id: null }] };
  const jsonBeacon = await requestJson(beaconUrl, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ state: jsonState })
  });
  assert.equal(jsonBeacon.status, 200);
  assert.deepEqual(jsonBeacon.body, { ok: true, rev: 2 });
  const readBack2 = await requestJson(`${baseUrl}/api/state`);
  assert.equal(readBack2.body.rev, 2);
  assert.deepEqual(readBack2.body.state, jsonState);

  const invalid = await requestJson(beaconUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ state: { posts: [] } })
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual(invalid.body, { error: "state 必须包含 posts 和 history 数组" });

  const wrongType = await requestJson(beaconUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "state=x"
  });
  assert.equal(wrongType.status, 415);

  const getBeacon = await requestJson(beaconUrl);
  assert.equal(getBeacon.status, 405);
});

test("DEMO_PERSIST 原子写状态文件且重启后恢复", async (context) => {
  await removeStateFiles();
  const children = [];
  context.after(async () => {
    for (const child of children) await stopChild(child);
    await removeStateFiles();
  });

  const first = await startDemoServer({ persist: true });
  children.push(first.child);
  const firstState = { posts: [{ id: "persist-p1" }], history: [] };
  const put1 = await requestJson(`${first.baseUrl}/api/state`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ state: firstState })
  });
  assert.equal(put1.body.rev, 1);
  assert.ok(existsSync(stateFile), "DEMO_PERSIST=1 应生成状态文件");
  assert.equal(existsSync(stateTempFile), false, "rename 成功后不应残留临时文件");
  const saved1 = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(saved1.rev, 1);
  assert.deepEqual(saved1.state, firstState);

  // 第二次 PUT 覆盖已有文件：仍走临时文件 + rename，且旧文件被替换。
  const secondState = { posts: [], history: [{ action: "comment", post_id: "p1" }] };
  const put2 = await requestJson(`${first.baseUrl}/api/state`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ state: secondState })
  });
  assert.equal(put2.body.rev, 2);
  assert.equal(existsSync(stateTempFile), false);
  const saved2 = JSON.parse(await readFile(stateFile, "utf8"));
  assert.equal(saved2.rev, 2);
  assert.deepEqual(saved2.state, secondState);

  // 重启一个进程，应从状态文件恢复 rev 和 state。
  await stopChild(first.child);
  const second = await startDemoServer({ persist: true });
  children.push(second.child);
  const restored = await requestJson(`${second.baseUrl}/api/state`);
  assert.deepEqual(restored.body, { ok: true, rev: 2, state: secondState });

  const deleted = await requestJson(`${second.baseUrl}/api/state`, {
    method: "DELETE"
  });
  assert.deepEqual(deleted.body, { ok: true, rev: 3, state: null });
  assert.equal(existsSync(stateFile), false, "DELETE 应删除状态文件");
});

test("DEMO_TOKEN 启用后状态与 Agent 接口需要令牌", async (context) => {
  const { child, baseUrl } = await startDemoServer({
    env: { DEMO_TOKEN: "test-token" }
  });
  context.after(() => stopChild(child));

  const unauthorized = { error: "需要有效的演示令牌" };

  const noToken = await requestJson(`${baseUrl}/api/state`);
  assert.equal(noToken.status, 401);
  assert.deepEqual(noToken.body, unauthorized);

  const wrongToken = await requestJson(`${baseUrl}/api/state`, {
    headers: { "X-Demo-Token": "wrong-token" }
  });
  assert.equal(wrongToken.status, 401);
  assert.deepEqual(wrongToken.body, unauthorized);

  const withHeader = await requestJson(`${baseUrl}/api/state`, {
    headers: { "X-Demo-Token": "test-token" }
  });
  assert.equal(withHeader.status, 200);
  assert.deepEqual(withHeader.body, { ok: true, rev: 0, state: null });

  const withQuery = await requestJson(`${baseUrl}/api/state?token=test-token`);
  assert.equal(withQuery.status, 200);

  const put = await requestJson(`${baseUrl}/api/state?token=test-token`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ state: { posts: [], history: [] } })
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.rev, 1);

  // health / bootstrap / 静态页面始终免令牌。
  assert.equal((await requestJson(`${baseUrl}/api/health`)).status, 200);
  assert.equal((await requestJson(`${baseUrl}/api/bootstrap`)).status, 200);
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /刘看山在冲浪/);

  // agent/act 无令牌 → 401。
  const actNoToken = await requestJson(`${baseUrl}/api/agent/act`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ snapshot: { posts: [], history: [] } })
  });
  assert.equal(actNoToken.status, 401);
  assert.deepEqual(actNoToken.body, unauthorized);

  // beacon 无令牌 → 401，带 query 令牌 → 200。
  const beaconNoToken = await requestJson(`${baseUrl}/api/state/beacon`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ state: { posts: [], history: [] } })
  });
  assert.equal(beaconNoToken.status, 401);
  const beaconWithToken = await requestJson(
    `${baseUrl}/api/state/beacon?token=test-token`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ state: { posts: [], history: [] } })
    }
  );
  assert.equal(beaconWithToken.status, 200);
  assert.equal(beaconWithToken.body.rev, 2);

  // SSE：无令牌 → 401；query 令牌可建连并拿到首帧。
  const streamNoToken = await fetch(`${baseUrl}/api/state/stream`);
  assert.equal(streamNoToken.status, 401);
  assert.deepEqual(await streamNoToken.json(), unauthorized);

  const controller = new AbortController();
  const stream = await fetch(`${baseUrl}/api/state/stream?token=test-token`, {
    signal: controller.signal
  });
  assert.equal(stream.status, 200);
  const reader = createSseReader(stream);
  const firstEvent = await reader.nextEvent();
  assert.equal(firstEvent.event, "state");
  assert.equal(JSON.parse(firstEvent.data).rev, 2);
  reader.cancel();
  controller.abort();
});

test("DEMO_RATE_LIMIT 超限返回 429 与 Retry-After", async (context) => {
  const { child, baseUrl } = await startDemoServer({
    env: { DEMO_RATE_LIMIT: "2/10" }
  });
  context.after(() => stopChild(child));

  const first = await fetch(`${baseUrl}/api/state`);
  assert.equal(first.status, 200);
  const second = await fetch(`${baseUrl}/api/state`);
  assert.equal(second.status, 200);

  const third = await fetch(`${baseUrl}/api/state`);
  assert.equal(third.status, 429);
  const retryAfterHeader = third.headers.get("retry-after");
  assert.match(retryAfterHeader ?? "", /^\d+$/);
  assert.ok(Number(retryAfterHeader) >= 1);
  const body = await third.json();
  assert.equal(body.error, "请求过于频繁");
  assert.equal(body.retryAfter, Number(retryAfterHeader));
  assert.ok(body.retryAfter <= 10);

  // health 与静态页面不受限流影响。
  assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
  assert.equal((await fetch(baseUrl)).status, 200);
});

test("所有响应带安全头（静态文件、API、404、SSE）", async (context) => {
  const { child, baseUrl } = await startDemoServer();
  context.after(() => stopChild(child));

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assertSecurityHeaders(page);

  const appJs = await fetch(`${baseUrl}/app.js`);
  assert.equal(appJs.status, 200);
  assertSecurityHeaders(appJs);

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assertSecurityHeaders(health);

  const notFound = await fetch(`${baseUrl}/missing-page-404`);
  assert.equal(notFound.status, 404);
  assertSecurityHeaders(notFound);

  const methodNotAllowed = await fetch(`${baseUrl}/api/state`, {
    method: "PATCH"
  });
  assert.equal(methodNotAllowed.status, 405);
  assertSecurityHeaders(methodNotAllowed);

  const controller = new AbortController();
  const stream = await fetch(`${baseUrl}/api/state/stream`, {
    signal: controller.signal
  });
  assert.equal(stream.status, 200);
  assertSecurityHeaders(stream);
  const reader = createSseReader(stream);
  await reader.nextEvent();
  reader.cancel();
  controller.abort();
});
