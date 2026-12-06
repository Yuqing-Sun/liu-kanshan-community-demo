/**
 * 多端同步检查：
 * - 共享状态 API（GET/PUT/DELETE）—— 在打开页面前执行，避免页面自身写入干扰 rev；
 * - SSE：页面内 EventSource 首帧、外部 PUT 后 2 秒内收到 rev 递增事件、关闭；
 * - beacon：text/plain POST /api/state/beacon、GET 回读、DELETE 清理；
 * - 同步采纳：外部 PUT rounds=7 后 2 秒内页面 #roundCount 变为 7 且 #syncBadge 出现「刚同步/多端已同步」；
 * - 移动端 #syncBadge 为 8x8 圆点。
 */

/* ------------------------------------------------------------------ */
/* 共享状态 API（页面加载前，原有 5 条断言）                           */
/* ------------------------------------------------------------------ */

export async function runStateApiChecks(ctx) {
  console.log("\n-- 8. 共享状态 API（页面加载前直连，避免页面同步轮询竞争） --");
  const stateUrl = `${ctx.serverBase()}/api/state`;

  // 服务端可能刚加上 /api/state：先重试几秒；仍 404 就把该组标记为 FAIL，不修改 server。
  let initial = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      initial = await ctx.requestJson(stateUrl);
      if (initial.status !== 404) break;
    } catch {
      initial = null;
    }
    await ctx.sleep(300);
  }
  if (!initial) {
    ctx.check("共享状态 API：GET /api/state 返回 200 且 rev 为整数", false, "请求 /api/state 失败");
    markRemainingStateApiChecksFailed(ctx, "未执行：/api/state 不可用（未修改 server）");
    return;
  }
  if (initial.status === 404) {
    ctx.check("共享状态 API：GET /api/state 返回 200 且 rev 为整数", false, "GET /api/state 仍返回 404");
    markRemainingStateApiChecksFailed(ctx, "未执行：/api/state 返回 404（未修改 server）");
    return;
  }

  const initialOk =
    initial.status === 200 &&
    initial.body?.ok === true &&
    Number.isInteger(initial.body?.rev) &&
    "state" in (initial.body ?? {});
  ctx.check(
    "共享状态 API：GET /api/state 返回 200 且 rev 为整数",
    initialOk,
    `HTTP ${initial.status}，body=${JSON.stringify(initial.body)}`
  );
  if (!initialOk) {
    markRemainingStateApiChecksFailed(ctx, `未执行：GET /api/state 响应异常（HTTP ${initial.status}）`);
    return;
  }

  const baseRev = initial.body.rev;
  const minimalState = { posts: [{ id: "e2e-api-post", title: "端到端 API 检查" }], history: [] };
  const put = await ctx.requestJson(stateUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state: minimalState })
  });
  ctx.check(
    "共享状态 API：PUT 最小 state 后 rev+1",
    put.status === 200 && put.body?.ok === true && put.body?.rev === baseRev + 1,
    `HTTP ${put.status}，rev ${baseRev} → ${put.body?.rev}`
  );

  const afterPut = await ctx.requestJson(stateUrl);
  ctx.check(
    "共享状态 API：GET 回读 rev 与内容一致",
    afterPut.status === 200 &&
      afterPut.body?.rev === baseRev + 1 &&
      JSON.stringify(afterPut.body?.state) === JSON.stringify(minimalState),
    `HTTP ${afterPut.status}，body=${JSON.stringify(afterPut.body)}`
  );

  const removed = await ctx.requestJson(stateUrl, { method: "DELETE" });
  ctx.check(
    "共享状态 API：DELETE 后 state 为 null 且 rev 递增",
    removed.status === 200 &&
      removed.body?.ok === true &&
      removed.body?.state === null &&
      removed.body?.rev === baseRev + 2,
    `HTTP ${removed.status}，body=${JSON.stringify(removed.body)}`
  );

  const afterDelete = await ctx.requestJson(stateUrl);
  ctx.check(
    "共享状态 API：DELETE 后 GET 回读 state 为 null",
    afterDelete.status === 200 &&
      afterDelete.body?.state === null &&
      afterDelete.body?.rev === baseRev + 2,
    `HTTP ${afterDelete.status}，body=${JSON.stringify(afterDelete.body)}`
  );
}

function markRemainingStateApiChecksFailed(ctx, detail) {
  for (const label of [
    "PUT 最小 state 后 rev+1",
    "GET 回读 rev 与内容一致",
    "DELETE 后 state 为 null 且 rev 递增",
    "DELETE 后 GET 回读 state 为 null"
  ]) {
    ctx.check(`共享状态 API：${label}`, false, detail);
  }
}

/* ------------------------------------------------------------------ */
/* SSE / beacon / 同步采纳（页面加载后）                               */
/* ------------------------------------------------------------------ */

/** 用 /api/bootstrap 的种子构造一份完整合法 state，避免页面采纳半成品 state 后渲染报错。 */
async function buildSeedState(ctx) {
  const bootstrap = await ctx.requestJson(`${ctx.serverBase()}/api/bootstrap`);
  if (bootstrap.status !== 200 || !bootstrap.body?.seed) {
    throw new Error(`读取 /api/bootstrap 失败（HTTP ${bootstrap.status}）`);
  }
  const seed = structuredClone(bootstrap.body.seed);
  return {
    ...seed,
    memory: structuredClone(bootstrap.body.memory ?? []),
    rounds: 0,
    skipCount: 0,
    traces: [],
    lastAction: null,
    lastSource: null,
    lastInspected: [],
    lastCandidateId: null,
    hotUpdatedAt: null,
    hotBatch: "A"
  };
}

function pageSseState() {
  const store = window.__e2eSse;
  return {
    count: store?.frames?.length ?? 0,
    readyState: store?.source?.readyState ?? -1,
    revisions: (store?.frames ?? []).map((frame) => frame?.rev ?? null),
    first: store?.frames?.[0] ?? null,
    last: store?.frames?.[store.frames.length - 1] ?? null,
    error: store?.error ?? null
  };
}

function pageAdoptState() {
  return {
    rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
    badge: (document.querySelector("#syncBadge")?.textContent ?? "").trim(),
    badgeHidden: document.querySelector("#syncBadge")?.hidden ?? true
  };
}

export async function runLiveChecks(ctx) {
  console.log("\n-- SSE / beacon / 同步采纳 --");
  const stateUrl = `${ctx.serverBase()}/api/state`;
  const baseState = await buildSeedState(ctx);

  // 页面每 25 秒自动刷新热搜、每 10 秒轮询兜底，都会自己 PUT 改写 rev；
  // 同步检查期间清掉这些定时器，只保留 SSE 主通道，保证 rev 断言稳定。
  await ctx.run(() => {
    for (let timerId = 1; timerId < 1000; timerId += 1) clearInterval(timerId);
  });

  // 1) 页面内 EventSource：首帧 + 外部 PUT 后 2 秒内收到 rev 递增事件 + 关闭。
  await ctx.run(() => {
    window.__e2eSse = { frames: [], source: null, error: null };
    const source = new EventSource("/api/state/stream");
    window.__e2eSse.source = source;
    source.addEventListener("state", (event) => {
      try {
        window.__e2eSse.frames.push(JSON.parse(event.data));
      } catch (error) {
        window.__e2eSse.error = String(error);
      }
    });
  });
  let firstFrame = null;
  try {
    firstFrame = await ctx.poll(
      pageSseState,
      [],
      (state) => state.count >= 1 && Number.isInteger(state.first?.rev),
      { timeout: 5000, interval: 80, label: "页面内 EventSource 收到首帧" }
    );
  } catch (error) {
    console.log(`  等待 SSE 首帧超时：${error.message}`);
    firstFrame = await ctx.run(pageSseState);
  }
  ctx.check(
    "SSE：页面内 new EventSource('/api/state/stream') 收到首帧",
    firstFrame.count >= 1 && Number.isInteger(firstFrame.first?.rev),
    `readyState=${firstFrame.readyState}，首帧 rev=${firstFrame.first?.rev}`
  );

  const putState = { ...baseState, rounds: 0 };
  const ssePut = await ctx.requestJson(stateUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state: putState })
  });
  const expectedRev = ssePut.body?.rev;
  let revEventOk = false;
  let revFrames = [];
  if (ssePut.status === 200 && Number.isInteger(expectedRev)) {
    try {
      const received = await ctx.poll(
        pageSseState,
        [],
        (state) => state.revisions.includes(expectedRev),
        { timeout: 2000, interval: 80, label: "SSE 2 秒内收到 rev 递增事件" }
      );
      revEventOk = received.revisions.includes(expectedRev);
      revFrames = received.revisions;
    } catch (error) {
      console.log(`  等待 SSE rev 事件超时：${error.message}`);
      const state = await ctx.run(pageSseState);
      revFrames = state.revisions;
    }
  }
  ctx.check(
    "SSE：外部 PUT /api/state 后 2 秒内收到 rev 递增事件",
    revEventOk,
    `PUT rev=${expectedRev}，收到 [${revFrames.join(",")}]`
  );

  await ctx.run(() => {
    try {
      window.__e2eSse?.source?.close?.();
    } catch {
      // 忽略关闭异常。
    }
  });
  let closed = false;
  try {
    const state = await ctx.poll(
      () => ({ readyState: window.__e2eSse?.source?.readyState ?? -1 }),
      [],
      (value) => value.readyState === 2,
      { timeout: 3000, label: "关闭页面内 EventSource" }
    );
    closed = state.readyState === 2;
  } catch (error) {
    console.log(`  等待 EventSource 关闭超时：${error.message}`);
  }
  ctx.check("SSE：关闭页面内 EventSource（readyState=CLOSED）", closed, closed ? "readyState=2" : "连接未关闭");

  // 2) 同步采纳：外部 PUT rounds=7 → 页面 2 秒内 #roundCount=7 且 badge 出现「刚同步/多端已同步」。
  const roundsState = { ...baseState, rounds: 7 };
  const adoptPut = await ctx.requestJson(stateUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state: roundsState })
  });
  let adopt = null;
  try {
    adopt = await ctx.poll(
      pageAdoptState,
      [],
      (state) =>
        state.rounds === 7 && (state.badge === "刚同步" || state.badge === "多端已同步"),
      { timeout: 2000, interval: 80, label: "2 秒内采纳外部 rounds=7" }
    );
  } catch (error) {
    console.log(`  等待页面采纳外部状态超时：${error.message}`);
    adopt = await ctx.run(pageAdoptState);
  }
  ctx.check(
    "同步采纳：外部 PUT rounds=7 后 2 秒内 #roundCount 变为 7",
    adopt?.rounds === 7,
    `实际 #roundCount=${adopt?.rounds}，PUT rev=${adoptPut.body?.rev}`
  );
  ctx.check(
    "同步采纳：#syncBadge 出现「刚同步」或「多端已同步」",
    adopt?.badge === "刚同步" || adopt?.badge === "多端已同步",
    `badge=“${adopt?.badge ?? ""}”`
  );

  const adoptDelete = await ctx.requestJson(stateUrl, { method: "DELETE" });
  ctx.check(
    "同步采纳：随后 DELETE 清理共享状态",
    adoptDelete.status === 200 && adoptDelete.body?.state === null && Number.isInteger(adoptDelete.body?.rev),
    `HTTP ${adoptDelete.status}，rev=${adoptDelete.body?.rev}`
  );

  // 3) beacon：text/plain POST → 200 且 GET rev 递增、回读 state 一致，随后 DELETE 清理。
  const beaconState = { ...baseState, rounds: 3, skipCount: 2 };
  const beforeBeacon = await ctx.requestJson(stateUrl);
  const beforeRev = beforeBeacon.body?.rev;
  const beaconResponse = await fetch(`${ctx.serverBase()}/api/state/beacon`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ state: beaconState })
  });
  let beaconBody = null;
  try {
    beaconBody = await beaconResponse.json();
  } catch {
    beaconBody = null;
  }
  const beaconOk =
    beaconResponse.status === 200 &&
    beaconBody?.ok === true &&
    Number.isInteger(beaconBody?.rev) &&
    beaconBody.rev > beforeRev;
  ctx.check(
    "beacon：POST /api/state/beacon（text/plain）返回 200 且 rev 递增",
    beaconOk,
    `HTTP ${beaconResponse.status}，rev ${beforeRev} → ${beaconBody?.rev}`
  );

  const readBack = await ctx.requestJson(stateUrl);
  const readBackOk =
    readBack.status === 200 &&
    readBack.body?.rev === beaconBody?.rev &&
    readBack.body?.state?.rounds === 3 &&
    Array.isArray(readBack.body?.state?.posts) &&
    readBack.body.state.posts.length === baseState.posts.length &&
    Array.isArray(readBack.body?.state?.history);
  ctx.check(
    "beacon：GET /api/state 回读到 beacon 写入的 state",
    readBackOk,
    `rev=${readBack.body?.rev}，posts=${readBack.body?.state?.posts?.length}，rounds=${readBack.body?.state?.rounds}`
  );

  const beaconDelete = await ctx.requestJson(stateUrl, { method: "DELETE" });
  ctx.check(
    "beacon：DELETE 清理共享状态",
    beaconDelete.status === 200 &&
      beaconDelete.body?.state === null &&
      Number.isInteger(beaconDelete.body?.rev),
    `HTTP ${beaconDelete.status}，rev=${beaconDelete.body?.rev}`
  );
}

/* ------------------------------------------------------------------ */
/* 安全响应头                                                         */
/* ------------------------------------------------------------------ */

export async function runSecurityHeaderChecks(ctx) {
  console.log("\n-- 安全响应头 --");
  const verify = async (label, url) => {
    const response = await fetch(url, { cache: "no-store" });
    const nosniff = response.headers.get("x-content-type-options");
    const frame = response.headers.get("x-frame-options");
    const csp = response.headers.get("content-security-policy") ?? "";
    const ok =
      response.ok &&
      nosniff === "nosniff" &&
      frame === "DENY" &&
      csp.includes("default-src 'self'") &&
      csp.includes("script-src 'self'");
    ctx.check(
      `安全头：${label} 返回 nosniff / DENY / CSP`,
      ok,
      `HTTP ${response.status}，nosniff=${nosniff}，X-Frame-Options=${frame}，CSP=${csp.slice(0, 110)}`
    );
  };

  try {
    await verify("首页 /", `${ctx.serverBase()}/`);
  } catch (error) {
    ctx.check("安全头：首页 / 返回 nosniff / DENY / CSP", false, error.message);
  }
  try {
    await verify("/api/health", `${ctx.serverBase()}/api/health`);
  } catch (error) {
    ctx.check("安全头：/api/health 返回 nosniff / DENY / CSP", false, error.message);
  }
}

/* ------------------------------------------------------------------ */
/* 令牌模式（临时 server DEMO_TOKEN=secret + CDP 隔离页面）            */
/* ------------------------------------------------------------------ */

export async function runTokenModeChecks(ctx) {
  console.log("\n-- 令牌模式（DEMO_TOKEN=secret） --");
  const token = "secret";
  let aux = null;
  let page = null;
  try {
    aux = await ctx.startAuxServer({ DEMO_TOKEN: token });
    const stateUrl = `${aux.base}/api/state`;

    const noToken = await ctx.requestJson(stateUrl);
    ctx.check(
      "令牌模式：不带令牌 GET /api/state 返回 401",
      noToken.status === 401 && Boolean(noToken.body?.error),
      `HTTP ${noToken.status}，body=${JSON.stringify(noToken.body)}`
    );

    const withToken = await ctx.requestJson(stateUrl, {
      headers: { "X-Demo-Token": token }
    });
    ctx.check(
      "令牌模式：带 X-Demo-Token 请求头 GET /api/state 返回 200",
      withToken.status === 200 && withToken.body?.ok === true,
      `HTTP ${withToken.status}，body=${JSON.stringify(withToken.body).slice(0, 120)}`
    );

    // 用 CDP 打开带 ?token=secret 的隔离页面（不影响主页面状态与错误收集）。
    page = await ctx.openIsolatedPage(`${aux.base}/?token=${token}`);
    let loaded = null;
    try {
      loaded = await page.poll(
        () => ({
          ready: document.readyState,
          cards: document.querySelectorAll("#feedList [data-post-card]").length,
          hots: document.querySelectorAll("#hotList .hot-item").length
        }),
        [],
        (state) => state.ready === "complete" && state.cards === 10 && state.hots === 8,
        { timeout: 20000, interval: 200, label: "令牌页面加载" }
      );
    } catch (error) {
      console.log(`  令牌页面加载等待超时：${error.message}`);
      loaded = await page.run(() => ({
        ready: document.readyState,
        cards: document.querySelectorAll("#feedList [data-post-card]").length,
        hots: document.querySelectorAll("#hotList .hot-item").length
      }));
    }
    ctx.check(
      "令牌模式：CDP 打开 ?token=secret 页面成功加载 10 篇讨论 / 8 条热搜",
      loaded.cards === 10 && loaded.hots === 8,
      `ready=${loaded.ready}，cards=${loaded.cards}，hots=${loaded.hots}`
    );

    await page.run(() => document.querySelector("#stepButton").click());
    let stepped = null;
    try {
      stepped = await page.poll(
        () => ({
          rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
          traces: document.querySelectorAll("#traceList .trace-item").length,
          errorText: (document.querySelector("#agentErrorText")?.textContent ?? "").trim(),
          errorHidden: document.querySelector("#agentError")?.hidden ?? true
        }),
        [],
        (state) => state.rounds >= 1,
        { timeout: 20000, interval: 200, label: "令牌页面单步执行" }
      );
    } catch (error) {
      console.log(`  令牌页面单步执行等待超时：${error.message}`);
      stepped = await page.run(() => ({
        rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
        traces: document.querySelectorAll("#traceList .trace-item").length,
        errorText: (document.querySelector("#agentErrorText")?.textContent ?? "").trim(),
        errorHidden: document.querySelector("#agentError")?.hidden ?? true
      }));
    }
    ctx.check(
      "令牌模式：页面内单步执行 Agent act 成功（roundCount >= 1）",
      stepped.rounds >= 1 && stepped.errorText.length === 0 && stepped.errorHidden === true,
      `roundCount=${stepped.rounds}，trace=${stepped.traces}，错误=“${stepped.errorText}”`
    );
  } catch (error) {
    ctx.check("令牌模式：临时 server + CDP 隔离页面流程", false, error.message);
  } finally {
    if (page) {
      try {
        await page.close();
      } catch {
        // 页面可能已关闭。
      }
    }
    await ctx.stopAuxServer(aux);
  }
}

/* ------------------------------------------------------------------ */
/* 移动端同步圆点                                                     */
/* ------------------------------------------------------------------ */

export async function runMobileBadgeCheck(ctx) {
  console.log("\n-- 移动端同步圆点 --");
  const readBadge = () => {
    const badge = document.querySelector("#syncBadge");
    const style = badge ? getComputedStyle(badge) : null;
    const bounds = badge ? badge.getBoundingClientRect() : null;
    return {
      hidden: badge?.hidden ?? true,
      display: style?.display ?? "missing",
      width: bounds ? Math.round(bounds.width) : 0,
      height: bounds ? Math.round(bounds.height) : 0,
      text: (badge?.textContent ?? "").trim()
    };
  };
  let badge = null;
  try {
    badge = await ctx.poll(
      readBadge,
      [],
      (state) => state.hidden === false && state.display !== "none" && state.width > 0,
      { timeout: 5000, interval: 100, label: "移动端 #syncBadge 可见" }
    );
  } catch (error) {
    console.log(`  等待移动端同步圆点超时：${error.message}`);
    badge = await ctx.run(readBadge);
  }
  ctx.check(
    "移动端：390x844 下 #syncBadge 显示（display 非 none）",
    badge.hidden === false && badge.display !== "none",
    `hidden=${badge.hidden}，display=${badge.display}`
  );
  ctx.check(
    "移动端：#syncBadge 为 8x8 圆点",
    badge.width === 8 && badge.height === 8,
    `实际 ${badge.width}x${badge.height}，文本“${badge.text}”`
  );
}
