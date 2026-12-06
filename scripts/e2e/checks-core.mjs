/**
 * 核心交互检查（桌面端 + 移动端），覆盖原有断言与本轮新功能：
 * 首页加载、通知中心、深色主题、演示记录弹窗/导出/导入、路演模式、
 * 热搜实时、热搜聚合、话题筛选、提到我、搜索建议、自主巡游、移动端布局、页面 JS 异常。
 */

import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** 把页面拉回推荐流 #/（视图/筛选复位），供后续检查使用。 */
async function returnToAllFeed(ctx, { label = "回到推荐流 #/" } = {}) {
  await ctx.run(() => {
    location.hash = "#/";
  });
  await ctx.poll(
    () => ({
      hash: location.hash,
      cards: document.querySelectorAll("#feedList [data-post-card]").length
    }),
    [],
    (state) => state.hash === "#/" && state.cards === 10,
    { timeout: 5000, interval: 150, label }
  );
}

/* ------------------------------------------------------------------ */
/* 1. 首页加载                                                        */
/* ------------------------------------------------------------------ */

async function phaseHome(ctx) {
  console.log("\n-- 1. 首页加载 --");
  const initial = await ctx.run(() => {
    const cards = [...document.querySelectorAll("#feedList [data-post-card]")].map(
      (card) => card.dataset.postCard
    );
    const hotBoard = document.querySelector("#hotBoard");
    const hotVisible = hotBoard
      ? hotBoard.offsetParent !== null && hotBoard.getBoundingClientRect().height > 0
      : false;
    return {
      cards,
      hotCount: document.querySelectorAll("#hotList .hot-item").length,
      mentionCount: Number(document.querySelector("#mentionCount")?.textContent ?? -1),
      mentionBadges: document.querySelectorAll("#feedList .mention-badge").length,
      hotVisible
    };
  });
  ctx.check(
    "首页加载：讨论列表 10 篇",
    initial.cards.length === 10,
    `实际 ${initial.cards.length}：[${initial.cards.join(",")}]`
  );
  ctx.check("首页加载：热搜榜 8 条", initial.hotCount === 8, `实际 ${initial.hotCount}`);
  ctx.check(
    "首页加载：@ 标记 2 条",
    initial.mentionCount === 2 && initial.mentionBadges >= 2,
    `导航计数=${initial.mentionCount}，讨论内标记=${initial.mentionBadges}`
  );
  ctx.check(
    "首页加载：热搜榜可见",
    initial.hotVisible,
    `#hotBoard visible=${initial.hotVisible}，热榜条目 ${initial.hotCount} 条`
  );
}

/* ------------------------------------------------------------------ */
/* 通知中心                                                           */
/* ------------------------------------------------------------------ */

async function phaseNotifications(ctx) {
  console.log("\n-- 通知中心 --");
  const initial = await ctx.run(() => {
    const count = document.querySelector("#notificationCount");
    return {
      text: (count?.textContent ?? "").trim(),
      hidden: count?.hidden ?? true,
      ariaLabel: document.querySelector("#notificationButton")?.getAttribute("aria-label") ?? ""
    };
  });
  ctx.check(
    "通知：初始 @ 提醒计数为 2",
    initial.text === "2" && initial.hidden === false,
    `badge=“${initial.text}”，hidden=${initial.hidden}，按钮 aria-label=“${initial.ariaLabel}”`
  );

  await ctx.run(() => document.querySelector("#notificationButton").click());
  let opened = null;
  try {
    opened = await ctx.poll(
      () => ({
        hidden: document.querySelector("#notificationPanel")?.hidden ?? true,
        expanded: document.querySelector("#notificationButton")?.getAttribute("aria-expanded"),
        items: document.querySelectorAll("#notificationPanel .notification-item").length
      }),
      [],
      (state) => state.hidden === false && state.items >= 2 && state.expanded === "true",
      { timeout: 4000, interval: 100, label: "通知面板展开" }
    );
  } catch (error) {
    console.log(`  通知面板展开等待超时：${error.message}`);
    opened = await ctx.run(() => ({
      hidden: document.querySelector("#notificationPanel")?.hidden ?? true,
      expanded: document.querySelector("#notificationButton")?.getAttribute("aria-expanded"),
      items: document.querySelectorAll("#notificationPanel .notification-item").length
    }));
  }
  ctx.check(
    "通知：点 #notificationButton 展开面板且至少 2 条提醒",
    opened.hidden === false && opened.items >= 2 && opened.expanded === "true",
    `hidden=${opened.hidden}，expanded=${opened.expanded}，提醒 ${opened.items} 条`
  );

  await ctx.run(() => document.querySelector("#notificationPanel .notification-item").click());
  let jumped = null;
  try {
    jumped = await ctx.poll(
      () => ({
        hash: location.hash,
        title: (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
        panelHidden: document.querySelector("#notificationPanel")?.hidden ?? true
      }),
      [],
      (state) =>
        state.hash === "#/mentions" && state.title.includes("提到我的") && state.panelHidden,
      { timeout: 5000, interval: 100, label: "点提醒跳转提到我" }
    );
  } catch (error) {
    console.log(`  通知跳转等待超时：${error.message}`);
    jumped = await ctx.run(() => ({
      hash: location.hash,
      title: (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
      panelHidden: document.querySelector("#notificationPanel")?.hidden ?? true
    }));
  }
  ctx.check(
    "通知：点第一条提醒跳转到「提到我」并收起面板",
    jumped.hash === "#/mentions" && jumped.title.includes("提到我的") && jumped.panelHidden,
    `hash=${jumped.hash}，标题=“${jumped.title}”，面板收起=${jumped.panelHidden}`
  );
  await returnToAllFeed(ctx);
}

/* ------------------------------------------------------------------ */
/* 深色主题                                                           */
/* ------------------------------------------------------------------ */

async function phaseTheme(ctx) {
  console.log("\n-- 深色主题 --");
  const initial = await ctx.run(() => ({
    theme: document.documentElement.dataset.theme ?? ""
  }));
  ctx.check("主题：初始为浅色模式", initial.theme === "light", `dataset.theme=“${initial.theme}”`);

  const readTheme = () => ({
    theme: document.documentElement.dataset.theme,
    background: getComputedStyle(document.body).backgroundColor,
    pressed: document.querySelector("#themeToggle")?.getAttribute("aria-pressed")
  });
  await ctx.run(() => document.querySelector("#themeToggle").click());
  let dark = null;
  try {
    dark = await ctx.poll(readTheme, [], (state) => state.theme === "dark", {
      timeout: 3000,
      interval: 80,
      label: "切换深色主题"
    });
  } catch (error) {
    console.log(`  切换深色主题等待超时：${error.message}`);
    dark = await ctx.run(readTheme);
  }
  ctx.check(
    "主题：切深色后 dataset.theme=dark 且 body 背景 rgb(18, 22, 28)",
    dark.theme === "dark" && dark.background === "rgb(18, 22, 28)",
    `theme=${dark.theme}，background=${dark.background}，aria-pressed=${dark.pressed}`
  );

  await ctx.run(() => document.querySelector("#themeToggle").click());
  let light = null;
  try {
    light = await ctx.poll(readTheme, [], (state) => state.theme === "light", {
      timeout: 3000,
      interval: 80,
      label: "切回浅色主题"
    });
  } catch (error) {
    console.log(`  切回浅色主题等待超时：${error.message}`);
    light = await ctx.run(readTheme);
  }
  ctx.check(
    "主题：再点一次切回浅色",
    light.theme === "light" && light.background !== "rgb(18, 22, 28)",
    `theme=${light.theme}，background=${light.background}，aria-pressed=${light.pressed}`
  );
}

/* ------------------------------------------------------------------ */
/* 演示记录弹窗 / 导出                                                */
/* ------------------------------------------------------------------ */

async function phaseDataDialog(ctx) {
  console.log("\n-- 演示记录弹窗 --");
  await ctx.run(() => document.querySelector("#dataButton").click());
  let opened = null;
  try {
    opened = await ctx.poll(
      () => ({
        open: document.querySelector("#dataDialog")?.open === true,
        summary: (document.querySelector("#dataSummary")?.textContent ?? "")
          .replace(/\s+/g, " ")
          .trim()
      }),
      [],
      (state) => state.open && state.summary.length > 0,
      { timeout: 4000, interval: 100, label: "打开演示记录弹窗" }
    );
  } catch (error) {
    console.log(`  打开演示记录弹窗等待超时：${error.message}`);
    opened = await ctx.run(() => ({
      open: document.querySelector("#dataDialog")?.open === true,
      summary: (document.querySelector("#dataSummary")?.textContent ?? "").replace(/\s+/g, " ").trim()
    }));
  }
  ctx.check(
    "演示记录：点 #dataButton 打开 #dataDialog 且 summary 非空",
    opened.open && opened.summary.length > 0,
    `open=${opened.open}，summary=“${opened.summary.slice(0, 90)}”`
  );

  await ctx.run(() => document.querySelector("#exportDataButton").click());
  let toasts = [];
  try {
    toasts = await ctx.poll(
      () => [...document.querySelectorAll("#toastRegion .toast")].map((node) => node.textContent.trim()),
      [],
      (texts) => texts.some((text) => text.includes("演示记录已导出为 JSON")),
      { timeout: 3000, interval: 100, label: "导出 toast" }
    );
  } catch (error) {
    console.log(`  导出 toast 等待超时：${error.message}`);
    toasts = await ctx.run(() =>
      [...document.querySelectorAll("#toastRegion .toast")].map((node) => node.textContent.trim())
    );
  }
  ctx.check(
    "演示记录：点 #exportDataButton 出现「演示记录已导出为 JSON」toast",
    toasts.some((text) => text.includes("演示记录已导出为 JSON")),
    `toast：[${toasts.join(" | ")}]`
  );

  await ctx.run(() => document.querySelector("#closeDataDialogButton").click());
}

/* ------------------------------------------------------------------ */
/* 路演模式                                                           */
/* ------------------------------------------------------------------ */

async function phaseDemoMode(ctx) {
  console.log("\n-- 路演模式 --");
  await ctx.run(() => document.querySelector("#demoModeButton").click());
  let opened = null;
  try {
    opened = await ctx.poll(
      () => ({
        hidden: document.querySelector("#demoPanel")?.hidden ?? true,
        progress: (document.querySelector("#demoProgress")?.textContent ?? "").trim(),
        title: (document.querySelector("#demoStepTitle")?.textContent ?? "").trim()
      }),
      [],
      (state) => state.hidden === false && state.progress.includes("准备"),
      { timeout: 4000, interval: 100, label: "打开路演模式" }
    );
  } catch (error) {
    console.log(`  打开路演模式等待超时：${error.message}`);
    opened = await ctx.run(() => ({
      hidden: document.querySelector("#demoPanel")?.hidden ?? true,
      progress: (document.querySelector("#demoProgress")?.textContent ?? "").trim(),
      title: (document.querySelector("#demoStepTitle")?.textContent ?? "").trim()
    }));
  }
  ctx.check(
    "路演模式：点 #demoModeButton 打开 #demoPanel 且进度为「准备 · 共 10 步」",
    opened.hidden === false && opened.progress === "准备 · 共 10 步",
    `hidden=${opened.hidden}，progress=“${opened.progress}”`
  );

  const readDemo = () => ({
    progress: (document.querySelector("#demoProgress")?.textContent ?? "").trim(),
    title: (document.querySelector("#demoStepTitle")?.textContent ?? "").trim(),
    targets: document.querySelectorAll(".demo-target").length
  });
  await ctx.run(() => document.querySelector("#demoNextButton").click());
  let step1 = null;
  try {
    step1 = await ctx.poll(readDemo, [], (state) => state.progress === "1 / 10", {
      timeout: 5000,
      interval: 100,
      label: "路演第一步 1 / 10"
    });
  } catch (error) {
    console.log(`  路演第一步等待超时：${error.message}`);
    step1 = await ctx.run(readDemo);
  }
  ctx.check(
    "路演模式：第一次「下一步」后进度为「1 / 10」",
    step1.progress === "1 / 10",
    `progress=“${step1.progress}”，标题=“${step1.title}”`
  );

  // 第一步会异步重置演示数据（「演示数据已恢复」toast），等它完成再推进，避免竞态。
  try {
    await ctx.poll(
      () => [...document.querySelectorAll("#toastRegion .toast")].map((node) => node.textContent),
      [],
      (texts) => texts.some((text) => text.includes("演示数据已恢复")),
      { timeout: 8000, interval: 100, label: "路演第一步数据重置完成" }
    );
  } catch (error) {
    console.log(`  路演第一步数据重置等待超时：${error.message}`);
  }

  await ctx.run(() => document.querySelector("#demoNextButton").click());
  let step2 = null;
  try {
    step2 = await ctx.poll(readDemo, [], (state) => state.progress === "2 / 10", {
      timeout: 6000,
      interval: 100,
      label: "路演第二步 2 / 10"
    });
  } catch (error) {
    console.log(`  路演第二步等待超时：${error.message}`);
    step2 = await ctx.run(readDemo);
  }
  ctx.check(
    "路演模式：步骤 2 标题为「打开热搜榜并筛选第 1 条」",
    step2.title === "打开热搜榜并筛选第 1 条",
    `progress=“${step2.progress}”，标题=“${step2.title}”`
  );
  ctx.check(
    "路演模式：当前步骤存在 .demo-target 高亮",
    step2.targets >= 1,
    `.demo-target 数量=${step2.targets}`
  );

  await ctx.run(() => document.querySelector("#demoExitButton").click());
  let exited = null;
  try {
    exited = await ctx.poll(
      () => ({
        hidden: document.querySelector("#demoPanel")?.hidden ?? true,
        expanded: document.querySelector("#demoModeButton")?.getAttribute("aria-expanded")
      }),
      [],
      (state) => state.hidden === true,
      { timeout: 3000, interval: 100, label: "退出路演模式" }
    );
  } catch (error) {
    console.log(`  退出路演模式等待超时：${error.message}`);
    exited = await ctx.run(() => ({
      hidden: document.querySelector("#demoPanel")?.hidden ?? true,
      expanded: document.querySelector("#demoModeButton")?.getAttribute("aria-expanded")
    }));
  }
  ctx.check(
    "路演模式：点 #demoExitButton 退出后面板隐藏",
    exited.hidden === true,
    `hidden=${exited.hidden}，aria-expanded=${exited.expanded}`
  );
  await returnToAllFeed(ctx);
}

/* ------------------------------------------------------------------ */
/* 演示记录导入（CDP DOM.setFileInputFiles）                          */
/* ------------------------------------------------------------------ */

async function phaseDataImport(ctx) {
  console.log("\n-- 演示记录导入 --");
  // 先打开数据弹窗（导入完成后 app 会自动关闭它）。
  await ctx.run(() => document.querySelector("#dataButton").click());
  await ctx.poll(
    () => document.querySelector("#dataDialog")?.open === true,
    [],
    (open) => open === true,
    { timeout: 4000, interval: 100, label: "打开演示记录弹窗" }
  );

  const bootstrap = await ctx.requestJson(`${ctx.serverBase()}/api/bootstrap`);
  if (bootstrap.status !== 200 || !bootstrap.body?.seed) {
    throw new Error(`读取 /api/bootstrap 失败（HTTP ${bootstrap.status}）`);
  }
  const seed = structuredClone(bootstrap.body.seed);
  const marker = "导入端到端标题：木工与城市";
  seed.posts[0].title = marker;
  const importedState = {
    posts: seed.posts,
    history: seed.history,
    hotSearches: seed.hotSearches,
    hotSearchesAlt: seed.hotSearchesAlt,
    hotSearchesC: seed.hotSearchesC,
    hotSearchesD: seed.hotSearchesD,
    hotBatch: "A",
    topics: seed.topics,
    memory: bootstrap.body.memory ?? [],
    rounds: 12,
    skipCount: 2,
    traces: [],
    lastAction: null,
    lastSource: null,
    lastInspected: [],
    lastCandidateId: null,
    hotUpdatedAt: null
  };
  const importFile = join(tmpdir(), `liu-kanshan-e2e-import-${Date.now()}.json`);
  writeFileSync(
    importFile,
    JSON.stringify({ app: "liu-kanshan-community-demo", version: 2, state: importedState }),
    "utf8"
  );
  try {
    await ctx.cdp.send("DOM.enable");
    const documentTree = await ctx.cdp.send("DOM.getDocument", { depth: 1 });
    const found = await ctx.cdp.send("DOM.querySelector", {
      nodeId: documentTree.root.nodeId,
      selector: "#importDataInput"
    });
    if (!found?.nodeId) throw new Error("找不到 #importDataInput");
    await ctx.cdp.send("DOM.setFileInputFiles", {
      nodeId: found.nodeId,
      files: [importFile]
    });
    // 部分浏览器版本 setFileInputFiles 不会自动派发 change，补派发一次；为空时处理器会自行忽略。
    await ctx.run(() => {
      document
        .querySelector("#importDataInput")
        .dispatchEvent(new Event("change", { bubbles: true }));
    });

    let imported = null;
    try {
      imported = await ctx.poll(
        () => ({
          rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
          title: (document.querySelector("#feedList [data-post-card] .post-title")?.textContent ?? "").trim(),
          dialogOpen: document.querySelector("#dataDialog")?.open === true
        }),
        [],
        (state) => state.rounds === 12,
        { timeout: 10000, interval: 150, label: "导入演示记录" }
      );
    } catch (error) {
      console.log(`  导入演示记录等待超时：${error.message}`);
      imported = await ctx.run(() => ({
        rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
        title: (document.querySelector("#feedList [data-post-card] .post-title")?.textContent ?? "").trim(),
        dialogOpen: document.querySelector("#dataDialog")?.open === true
      }));
    }
    ctx.check(
      "演示记录：导入 JSON 后 #roundCount 更新为 12",
      imported.rounds === 12,
      `实际 rounds=${imported.rounds}`
    );
    ctx.check(
      "演示记录：导入 JSON 后帖子标题更新",
      imported.title.includes("导入端到端标题"),
      `第一张卡片标题=“${imported.title}”`
    );
  } finally {
    try {
      rmSync(importFile, { force: true });
    } catch {
      // 临时文件清理失败不影响断言。
    }
  }

  // 恢复干净演示数据，保证后续路由/同步/移动端检查基于种子数据。
  await ctx.run(() => document.querySelector("#resetButton").click());
  await ctx.poll(
    () => ({
      rounds: Number(document.querySelector("#roundCount")?.textContent ?? -1),
      cards: document.querySelectorAll("#feedList [data-post-card]").length
    }),
    [],
    (state) => state.rounds === 0 && state.cards === 10,
    { timeout: 10000, interval: 150, label: "重置回种子数据" }
  );
}

/* ------------------------------------------------------------------ */
/* 2. 热搜实时                                                        */
/* ------------------------------------------------------------------ */

function pageHotSnapshot() {
  const firstItem = document.querySelector("#hotList .hot-item");
  return {
    updated: (document.querySelector("#hotUpdatedAt")?.textContent ?? "").trim(),
    firstHeat: (firstItem?.querySelector(".hot-heat")?.textContent ?? "").trim(),
    firstTitle: (firstItem?.querySelector(".hot-item__title")?.textContent ?? "").trim()
  };
}

async function phaseHotRealtime(ctx) {
  console.log("\n-- 2. 热搜实时 --");
  const before = await ctx.run(pageHotSnapshot);
  await ctx.run(() => document.querySelector("#refreshHotButton").click());

  let updatedOk = true;
  let after = null;
  try {
    after = await ctx.poll(
      pageHotSnapshot,
      [],
      (snapshot) => snapshot.updated.includes("更新于"),
      { timeout: 5000, interval: 150, label: "#hotUpdatedAt 显示“更新于”" }
    );
  } catch (error) {
    updatedOk = false;
    after = await ctx.run(pageHotSnapshot);
    console.log(`  等待 #hotUpdatedAt 超时：${error.message}`);
  }
  ctx.check(
    "热搜实时：点击 #refreshHotButton 后 #hotUpdatedAt 更新为“更新于 …”",
    updatedOk &&
      Boolean(after?.updated) &&
      after.updated.includes("更新于") &&
      after.updated !== before.updated,
    `刷新前“${before.updated}”，刷新后“${after?.updated ?? ""}”`
  );

  // 第一行热度文本按 1% 左右随机增长再格式化到 0.1 万，极小概率显示文本恰好不变；
  // 最多再点 4 次刷新，保证断言稳定。
  let attempts = 1;
  let latest = after ?? before;
  while (latest.firstHeat === before.firstHeat && attempts < 5) {
    await ctx.run(() => document.querySelector("#refreshHotButton").click());
    await ctx.sleep(260);
    latest = await ctx.run(pageHotSnapshot);
    attempts += 1;
  }
  ctx.check(
    "热搜实时：热榜第一行热度文本变化",
    latest.firstHeat !== before.firstHeat && latest.firstHeat.length > 0,
    `刷新前“${before.firstHeat}”，刷新 ${attempts} 次后“${latest.firstHeat}”（第一行：${latest.firstTitle}）`
  );
}

/* ------------------------------------------------------------------ */
/* 3. 热搜聚合                                                        */
/* ------------------------------------------------------------------ */

async function phaseHotAggregate(ctx) {
  console.log("\n-- 3. 热搜聚合 --");
  await ctx.run(() => {
    const firstHot = document.querySelector("#hotList .hot-item__button");
    if (firstHot) firstHot.click();
  });

  let filterState = null;
  try {
    filterState = await ctx.poll(
      () => ({
        barVisible: (() => {
          const bar = document.querySelector("#feedFilterBar");
          return Boolean(bar) && bar.hidden === false && bar.offsetParent !== null;
        })(),
        aggregateVisible: (() => {
          const button = document.querySelector("#hotAggregateButton");
          return Boolean(button) && button.hidden === false && button.offsetParent !== null;
        })()
      }),
      [],
      (state) => state.barVisible && state.aggregateVisible,
      { timeout: 5000, label: "点热搜后出现筛选条与聚合按钮" }
    );
  } catch (error) {
    console.log(`  等待筛选条超时：${error.message}`);
    filterState = await ctx.run(() => {
      const bar = document.querySelector("#feedFilterBar");
      const button = document.querySelector("#hotAggregateButton");
      return {
        barVisible: Boolean(bar) && bar.hidden === false && bar.offsetParent !== null,
        aggregateVisible: Boolean(button) && button.hidden === false && button.offsetParent !== null
      };
    });
  }
  ctx.check(
    "热搜聚合：点第一条热搜后出现 #feedFilterBar 且 #hotAggregateButton 可见",
    filterState.barVisible && filterState.aggregateVisible,
    `filterBar=${filterState.barVisible}，aggregateButton=${filterState.aggregateVisible}`
  );

  await ctx.run(() => document.querySelector("#hotAggregateButton").click());
  const readDialog = () => ({
    open: document.querySelector("#hotDetailDialog")?.open === true,
    title: (document.querySelector("#hotDetailTitle")?.textContent ?? "").trim(),
    related: document.querySelectorAll("#hotDetailList .hot-detail-post").length
  });
  let dialog = null;
  try {
    dialog = await ctx.poll(readDialog, [], (state) => state.open && state.title.length > 0, {
      timeout: 5000,
      label: "热搜聚合弹窗打开"
    });
  } catch (error) {
    console.log(`  等待热搜聚合弹窗超时：${error.message}`);
    dialog = await ctx.run(readDialog);
  }
  ctx.check("热搜聚合：点击 #hotAggregateButton 打开 #hotDetailDialog", dialog.open, `open=${dialog.open}`);
  ctx.check("热搜聚合：弹窗标题非空", dialog.title.length > 0, `标题=“${dialog.title}”`);
  ctx.check("热搜聚合：弹窗内关联讨论条目 >= 1", dialog.related >= 1, `实际 ${dialog.related}`);

  await ctx.run(() => document.querySelector("#hotDetailCloseButton").click());
  let closed = false;
  try {
    await ctx.poll(
      () => document.querySelector("#hotDetailDialog")?.open === false,
      [],
      (isClosed) => isClosed === true,
      { timeout: 3000, label: "热搜聚合弹窗关闭" }
    );
    closed = true;
  } catch (error) {
    console.log(`  等待热搜聚合弹窗关闭超时：${error.message}`);
  }
  ctx.check(
    "热搜聚合：点击 #hotDetailCloseButton 后弹窗关闭",
    closed,
    closed ? "已关闭" : "弹窗仍在打开状态"
  );
}

/* ------------------------------------------------------------------ */
/* 4. 话题筛选                                                        */
/* ------------------------------------------------------------------ */

async function phaseTopicFilter(ctx) {
  console.log("\n-- 4. 话题筛选 --");
  await ctx.run(() => document.querySelector("#clearFilterButton").click());
  try {
    await ctx.poll(
      () => document.querySelector("#feedFilterBar")?.hidden === true,
      [],
      (hidden) => hidden === true,
      { timeout: 4000, label: "清除热搜筛选" }
    );
  } catch (error) {
    console.log(`  清除热搜筛选超时：${error.message}`);
  }

  await ctx.run(() => {
    const topicTag = document.querySelector('#feedList .post-tag--topic[data-topic-id="t-travel"]');
    if (topicTag) topicTag.click();
  });

  const readTopicFilter = () => ({
    cards: [...document.querySelectorAll("#feedList [data-post-card]")].map(
      (card) => card.dataset.postCard
    ),
    barVisible: (() => {
      const bar = document.querySelector("#feedFilterBar");
      return Boolean(bar) && bar.hidden === false && bar.offsetParent !== null;
    })()
  });
  let topicState = null;
  try {
    topicState = await ctx.poll(
      readTopicFilter,
      [],
      (state) => state.cards.length === 1 && state.cards[0] === "p3",
      { timeout: 5000, label: "话题 #t-travel 只剩 p3" }
    );
  } catch (error) {
    console.log(`  等待话题筛选超时：${error.message}`);
    topicState = await ctx.run(readTopicFilter);
  }
  ctx.check(
    "话题筛选：点帖子里的 #t-travel 话题标签后只剩 p3",
    topicState.cards.length === 1 && topicState.cards[0] === "p3",
    `实际 [${topicState.cards.join(",")}]`
  );
  ctx.check("话题筛选：#feedFilterBar 可见", topicState.barVisible, `visible=${topicState.barVisible}`);
}

/* ------------------------------------------------------------------ */
/* 5. 提到我                                                          */
/* ------------------------------------------------------------------ */

async function phaseMentions(ctx) {
  console.log("\n-- 5. 提到我 --");
  await ctx.run(() => document.querySelector('.left-rail [data-view="mentions"]').click());
  const readMentions = () => ({
    title: (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
    cards: [...document.querySelectorAll("#feedList [data-post-card]")].map(
      (card) => card.dataset.postCard
    ),
    mentionComments: document.querySelectorAll("#feedList .comment.is-mention").length
  });
  let mentions = null;
  try {
    mentions = await ctx.poll(readMentions, [], (state) => state.title.includes("提到我的"), {
      timeout: 5000,
      label: "进入提到我视图"
    });
  } catch (error) {
    console.log(`  等待提到我视图超时：${error.message}`);
    mentions = await ctx.run(readMentions);
  }
  ctx.check(
    "提到我：点左侧导航后只显示 p3 / p7",
    mentions.cards.length === 2 && mentions.cards.includes("p3") && mentions.cards.includes("p7"),
    `实际 [${mentions.cards.join(",")}]，标题“${mentions.title}”`
  );
  ctx.check(
    "提到我：.comment.is-mention 数量 >= 2",
    mentions.mentionComments >= 2,
    `实际 ${mentions.mentionComments}`
  );
}

/* ------------------------------------------------------------------ */
/* 6. 搜索建议                                                        */
/* ------------------------------------------------------------------ */

async function phaseSearchSuggestions(ctx) {
  console.log("\n-- 6. 搜索建议 --");
  const readSuggestions = () => ({
    hidden: document.querySelector("#searchSuggestions")?.hidden ?? true,
    count: document.querySelectorAll("#searchSuggestions .search-suggestion").length,
    visible: (() => {
      const list = document.querySelector("#searchSuggestions");
      return Boolean(list) && list.hidden === false && list.offsetParent !== null;
    })()
  });

  await ctx.run(() => {
    const input = document.querySelector("#searchInput");
    input.value = "木工";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  let suggestions = null;
  try {
    suggestions = await ctx.poll(
      readSuggestions,
      [],
      (state) => state.count >= 1 && state.visible,
      { timeout: 4000, label: "搜索建议出现" }
    );
  } catch (error) {
    console.log(`  等待搜索建议超时：${error.message}`);
    suggestions = await ctx.run(readSuggestions);
  }
  ctx.check(
    "搜索建议：输入“木工”后 #searchSuggestions 可见",
    suggestions.visible,
    `hidden=${suggestions.hidden}`
  );
  ctx.check("搜索建议：至少 1 条建议", suggestions.count >= 1, `实际 ${suggestions.count} 条`);

  await ctx.run(() => {
    const firstSuggestion = document.querySelector("#searchSuggestions .search-suggestion");
    if (firstSuggestion) firstSuggestion.click();
  });
  let collapsed = false;
  try {
    await ctx.poll(
      () => document.querySelector("#searchSuggestions")?.hidden ?? true,
      [],
      (hidden) => hidden === true,
      { timeout: 3000, label: "建议列表收起" }
    );
    collapsed = true;
  } catch (error) {
    console.log(`  等待建议列表收起超时：${error.message}`);
  }
  ctx.check("搜索建议：点击第一条建议后建议列表收起", collapsed, collapsed ? "已收起" : "列表仍展开");

  const feedState = await ctx.run(() => ({
    cards: document.querySelectorAll("#feedList [data-post-card]").length,
    title: (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
    listHidden: document.querySelector("#feedList")?.hidden ?? false
  }));
  ctx.check(
    "搜索建议：点击建议后页面仍正常",
    feedState.cards >= 1 && feedState.title.length > 0 && feedState.listHidden === false,
    `讨论=${feedState.cards}，标题=“${feedState.title}”`
  );
}

/* ------------------------------------------------------------------ */
/* 7. 自主巡游                                                        */
/* ------------------------------------------------------------------ */

async function phasePatrol(ctx) {
  console.log("\n-- 7. 自主巡游 --");
  await ctx.run(() => document.querySelector('.left-rail [data-view="all"]').click());
  await ctx.poll(
    () => (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
    [],
    (title) => title === "推荐讨论",
    { timeout: 4000, label: "回到推荐" }
  );

  await ctx.run(() => document.querySelector("#runButton").click());
  await ctx.sleep(400);

  // 演示适配器通常 5 轮内结束（第 5 轮选择跳过）；若因热搜排名随机互换导致提前跳过，
  // 再次点击 #runButton 继续，最多 4 次点击、总计 30 秒。
  const readRunState = () => ({
    rounds: Number(document.querySelector("#roundCount")?.textContent ?? 0),
    busy: document.querySelector("#runButton")?.classList.contains("is-busy") ?? false,
    auto: (document.querySelector(".run-button-label")?.textContent ?? "").trim() === "停止巡游"
  });
  const deadline = Date.now() + 30000;
  let last = null;
  let clicks = 1;
  let finished = false;
  while (Date.now() < deadline) {
    last = await ctx.run(readRunState);
    if (last.rounds >= 5 && !last.busy && !last.auto) {
      finished = true;
      break;
    }
    if (!last.busy && !last.auto && last.rounds < 5 && clicks < 4) {
      await ctx.sleep(400);
      await ctx.run(() => document.querySelector("#runButton").click());
      clicks += 1;
      continue;
    }
    await ctx.sleep(250);
  }
  ctx.check(
    "自主巡游：30 秒内 #roundCount >= 5",
    finished,
    last
      ? `rounds=${last.rounds}，busy=${last.busy}，auto=${last.auto}，点击 ${clicks} 次`
      : "未读取到巡游状态"
  );
  if (!finished) {
    ctx.check("自主巡游：#sourceNote 含“本轮选中”", false, "未执行：巡游未完成");
    ctx.check("自主巡游：#inspectedPanel 可见", false, "未执行：巡游未完成");
    ctx.check("自主巡游：.inspected-item 数量为 3", false, "未执行：巡游未完成");
    ctx.check("自主巡游：判断记录含来源标签", false, "未执行：巡游未完成");
    return;
  }

  const patrol = await ctx.run(() => {
    const panel = document.querySelector("#inspectedPanel");
    const display = panel ? getComputedStyle(panel).display : "missing";
    return {
      rounds: Number(document.querySelector("#roundCount")?.textContent ?? 0),
      sourceNote: (document.querySelector("#sourceNote")?.textContent ?? "").trim(),
      inspectedHidden: panel ? panel.hidden : true,
      inspectedDisplay: display,
      inspectedCount: document.querySelectorAll("#inspectedList .inspected-item").length,
      traceSources: document.querySelectorAll("#traceList .trace-item .trace-source").length,
      traces: document.querySelectorAll("#traceList .trace-item").length
    };
  });
  ctx.check("自主巡游：#roundCount >= 5", patrol.rounds >= 5, `实际 ${patrol.rounds}`);
  ctx.check(
    "自主巡游：#sourceNote 含“本轮选中”",
    patrol.sourceNote.includes("本轮选中"),
    `sourceNote=“${patrol.sourceNote}”`
  );
  ctx.check(
    "自主巡游：#inspectedPanel 可见",
    patrol.inspectedHidden === false && patrol.inspectedDisplay !== "none",
    `hidden=${patrol.inspectedHidden}，display=${patrol.inspectedDisplay}`
  );
  ctx.check(
    "自主巡游：.inspected-item 数量为 3",
    patrol.inspectedCount === 3,
    `实际 ${patrol.inspectedCount}`
  );
  ctx.check(
    "自主巡游：判断记录含来源标签",
    patrol.traces >= 1 && patrol.traceSources >= 1,
    `判断记录 ${patrol.traces} 条，来源标签 ${patrol.traceSources} 个`
  );
}

/* ------------------------------------------------------------------ */
/* 9. 移动端（390x844）                                               */
/* ------------------------------------------------------------------ */

async function phaseMobile(ctx) {
  console.log("\n-- 9. 移动端（390x844） --");
  await ctx.setViewport(390, 844, true);
  await ctx.reload();
  await ctx.poll(
    () => {
      const cards = document.querySelectorAll("#feedList [data-post-card]").length;
      const hots = document.querySelectorAll("#hotList .hot-item").length;
      return { ready: document.readyState, cards, hots };
    },
    [],
    (state) => state.ready === "complete" && state.cards === 10 && state.hots === 8,
    { timeout: 20000, interval: 200, label: "移动端首页渲染" }
  );
  await ctx.sleep(300);

  const readMobile = () => {
    const mobileViews = document.querySelector(".mobile-views");
    const toggle = document.querySelector("#hotToggleButton");
    return {
      mobileViewsDisplay: mobileViews ? getComputedStyle(mobileViews).display : "missing",
      visibleHotItems: [...document.querySelectorAll("#hotList .hot-item")].filter(
        (item) => item.offsetParent !== null
      ).length,
      hotTotal: document.querySelectorAll("#hotList .hot-item").length,
      toggleVisible: Boolean(toggle) && !toggle.hidden && toggle.offsetParent !== null
    };
  };
  let mobile = null;
  try {
    mobile = await ctx.poll(
      readMobile,
      [],
      (state) => state.mobileViewsDisplay !== "none" && state.hotTotal === 8,
      { timeout: 8000, label: "移动端布局与热搜" }
    );
  } catch (error) {
    console.log(`  等待移动端布局超时：${error.message}`);
    mobile = await ctx.run(readMobile);
  }
  ctx.check(
    "移动端：390px 视口下 .mobile-views 显示",
    mobile.mobileViewsDisplay !== "none" && mobile.mobileViewsDisplay !== "missing",
    `display=${mobile.mobileViewsDisplay}`
  );
  ctx.check(
    "移动端：热搜默认只显示 5 条（offsetParent 判断）",
    mobile.visibleHotItems === 5,
    `实际可见 ${mobile.visibleHotItems}/${mobile.hotTotal} 条`
  );

  await ctx.run(() => document.querySelector("#hotToggleButton").click());
  const readExpanded = () => ({
    visible: [...document.querySelectorAll("#hotList .hot-item")].filter(
      (item) => item.offsetParent !== null
    ).length,
    ariaExpanded: document.querySelector("#hotToggleButton")?.getAttribute("aria-expanded") ?? null
  });
  let expanded = null;
  try {
    expanded = await ctx.poll(readExpanded, [], (state) => state.visible === 8, {
      timeout: 4000,
      label: "展开全部热搜"
    });
  } catch (error) {
    console.log(`  等待热搜展开超时：${error.message}`);
    expanded = await ctx.run(readExpanded);
  }
  ctx.check(
    "移动端：点 #hotToggleButton 后热搜显示 8 条",
    expanded.visible === 8,
    `实际可见 ${expanded.visible} 条，aria-expanded=${expanded.ariaExpanded}`
  );

  await ctx.run(() => document.querySelector('.mobile-views [data-view="mentions"]').click());
  const readMobileMentions = () => ({
    cards: [...document.querySelectorAll("#feedList [data-post-card]")].map(
      (card) => card.dataset.postCard
    ),
    title: (document.querySelector("#feedTitle")?.textContent ?? "").trim()
  });
  let mobileMentions = null;
  try {
    mobileMentions = await ctx.poll(
      readMobileMentions,
      [],
      (state) => state.cards.length === 2 && state.cards.includes("p3") && state.cards.includes("p7"),
      { timeout: 5000, label: "移动端提到我视图" }
    );
  } catch (error) {
    console.log(`  等待移动端提到我视图超时：${error.message}`);
    mobileMentions = await ctx.run(readMobileMentions);
  }
  ctx.check(
    "移动端：点 .mobile-views 的“提到我”只显示 p3 / p7",
    mobileMentions.cards.length === 2 &&
      mobileMentions.cards.includes("p3") &&
      mobileMentions.cards.includes("p7"),
    `实际 [${mobileMentions.cards.join(",")}]，标题“${mobileMentions.title}”`
  );
}

/* ------------------------------------------------------------------ */
/* 导出                                                               */
/* ------------------------------------------------------------------ */

export async function runDesktop(ctx) {
  await phaseHome(ctx);
  await phaseNotifications(ctx);
  await phaseTheme(ctx);
  await phaseDataDialog(ctx);
  await phaseDemoMode(ctx);
  await phaseHotRealtime(ctx);
  await phaseHotAggregate(ctx);
  await phaseTopicFilter(ctx);
  await phaseMentions(ctx);
  await phaseSearchSuggestions(ctx);
  await phasePatrol(ctx);
  await phaseDataImport(ctx);
}

export async function runMobile(ctx) {
  await phaseMobile(ctx);
}

export function checkNoPageErrors(ctx) {
  console.log("\n-- 10. 无页面 JS 异常 --");
  ctx.check(
    "无页面 JS 异常（Runtime.exceptionThrown / Log.entryAdded error）",
    ctx.pageErrors.length === 0,
    ctx.pageErrors.length ? ctx.pageErrors.slice(0, 3).join(" ｜ ") : "无异常"
  );
}
