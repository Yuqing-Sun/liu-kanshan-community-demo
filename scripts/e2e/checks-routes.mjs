/**
 * 深链路由与「换一批」热搜检查。
 *
 * 深链：`#/hot/:hotId`、`#/topic/:topicId`、`#/post/:postId`，刷新保留，前进/后退可用。
 * 换一批：`#swapHotButton` 在第 1 批 / 第 2 批热搜之间切换，`#hotBatchLabel` 显示批次。
 */

function pageRouteSnapshot() {
  const cards = [...document.querySelectorAll("#feedList [data-post-card]")].map(
    (card) => card.dataset.postCard
  );
  const bar = document.querySelector("#feedFilterBar");
  return {
    hash: location.hash,
    title: (document.querySelector("#feedTitle")?.textContent ?? "").trim(),
    cards,
    barVisible: Boolean(bar) && bar.hidden === false && bar.offsetParent !== null
  };
}

async function phaseDeepLinks(ctx) {
  console.log("\n-- 深链路由 --");

  // 从推荐流 `#/` 出发；深链用 location.hash 设置，等价于用户直接访问带 hash 的地址。
  await ctx.run(() => {
    location.hash = "#/";
  });
  let reset = null;
  try {
    reset = await ctx.poll(
      pageRouteSnapshot,
      [],
      (state) => state.hash === "#/" && state.cards.length === 10 && state.barVisible === false,
      { timeout: 5000, label: "回到推荐流 #/" }
    );
  } catch (error) {
    console.log(`  回到推荐流超时：${error.message}`);
    reset = await ctx.run(pageRouteSnapshot);
  }
  ctx.check(
    "深链：回到 #/ 恢复推荐流 10 篇讨论",
    reset.hash === "#/" && reset.cards.length === 10,
    `hash=${reset.hash}，讨论=${reset.cards.length} 篇`
  );

  // 1) 话题深链：#/topic/t-travel。
  await ctx.run(() => {
    location.hash = "#/topic/t-travel";
  });
  let topicRoute = null;
  try {
    topicRoute = await ctx.poll(
      pageRouteSnapshot,
      [],
      (state) => state.hash === "#/topic/t-travel" && state.cards.length === 1 && state.cards[0] === "p3",
      { timeout: 5000, label: "话题深链 #/topic/t-travel 只剩 p3" }
    );
  } catch (error) {
    console.log(`  话题深链等待超时：${error.message}`);
    topicRoute = await ctx.run(pageRouteSnapshot);
  }
  ctx.check(
    "深链：设置 #/topic/t-travel 后只剩 p3",
    topicRoute.hash === "#/topic/t-travel" &&
      topicRoute.cards.length === 1 &&
      topicRoute.cards[0] === "p3",
    `实际 [${topicRoute.cards.join(",")}]`
  );
  ctx.check(
    "深链：#/topic/t-travel 筛选条可见",
    topicRoute.barVisible,
    `visible=${topicRoute.barVisible}`
  );

  // 2) 刷新保留深链。
  await ctx.reload();
  let reloadedRoute = null;
  try {
    reloadedRoute = await ctx.poll(
      () => {
        const cards = [...document.querySelectorAll("#feedList [data-post-card]")].map(
          (card) => card.dataset.postCard
        );
        const bar = document.querySelector("#feedFilterBar");
        return {
          ready: document.readyState,
          hash: location.hash,
          hots: document.querySelectorAll("#hotList .hot-item").length,
          cards,
          barVisible: Boolean(bar) && bar.hidden === false && bar.offsetParent !== null
        };
      },
      [],
      (state) =>
        state.ready === "complete" &&
        state.hots === 8 &&
        state.hash === "#/topic/t-travel" &&
        state.cards.length === 1 &&
        state.cards[0] === "p3",
      { timeout: 20000, interval: 200, label: "刷新后仍为话题深链" }
    );
  } catch (error) {
    console.log(`  刷新后话题深链等待超时：${error.message}`);
    reloadedRoute = await ctx.run(pageRouteSnapshot);
  }
  ctx.check(
    "深链：Page.reload 后仍停留 #/topic/t-travel 且只剩 p3",
    reloadedRoute.hash === "#/topic/t-travel" &&
      reloadedRoute.cards.length === 1 &&
      reloadedRoute.cards[0] === "p3",
    `hash=${reloadedRoute.hash}，实际 [${reloadedRoute.cards.join(",")}]`
  );

  // 3) 热搜深链：#/hot/hot-wood。
  await ctx.run(() => {
    location.hash = "#/hot/hot-wood";
  });
  let hotRoute = null;
  try {
    hotRoute = await ctx.poll(
      pageRouteSnapshot,
      [],
      (state) => state.hash === "#/hot/hot-wood" && state.cards.length === 1 && state.cards[0] === "p1",
      { timeout: 5000, label: "热搜深链 #/hot/hot-wood 只剩 p1" }
    );
  } catch (error) {
    console.log(`  热搜深链等待超时：${error.message}`);
    hotRoute = await ctx.run(pageRouteSnapshot);
  }
  ctx.check(
    "深链：设置 #/hot/hot-wood 后只剩 p1",
    hotRoute.hash === "#/hot/hot-wood" &&
      hotRoute.cards.length === 1 &&
      hotRoute.cards[0] === "p1",
    `hash=${hotRoute.hash}，实际 [${hotRoute.cards.join(",")}]`
  );

  // 4) 帖子深链：#/post/p1 → 帖子展开并高亮。
  await ctx.run(() => {
    location.hash = "#/post/p1";
  });
  let postRoute = null;
  try {
    postRoute = await ctx.poll(
      () => {
        const card = document.querySelector('#feedList [data-post-card="p1"]');
        return {
          hash: location.hash,
          cards: document.querySelectorAll("#feedList [data-post-card]").length,
          expanded: card?.classList.contains("is-expanded") ?? false,
          highlighted: card?.classList.contains("is-highlighted") ?? false
        };
      },
      [],
      (state) =>
        state.hash === "#/post/p1" && state.cards === 10 && state.expanded && state.highlighted,
      { timeout: 5000, label: "帖子深链 #/post/p1 展开并高亮" }
    );
  } catch (error) {
    console.log(`  帖子深链等待超时：${error.message}`);
    postRoute = await ctx.run(() => {
      const card = document.querySelector('#feedList [data-post-card="p1"]');
      return {
        hash: location.hash,
        cards: document.querySelectorAll("#feedList [data-post-card]").length,
        expanded: card?.classList.contains("is-expanded") ?? false,
        highlighted: card?.classList.contains("is-highlighted") ?? false
      };
    });
  }
  ctx.check(
    "深链：#/post/p1 对应帖子展开",
    postRoute.hash === "#/post/p1" && postRoute.expanded,
    `hash=${postRoute.hash}，expanded=${postRoute.expanded}`
  );
  ctx.check(
    "深链：#/post/p1 对应帖子高亮",
    postRoute.highlighted,
    `highlighted=${postRoute.highlighted}`
  );

  // 5) 浏览器后退：从 #/post/p1 后退回 #/hot/hot-wood，路由与页面同步。
  await ctx.run(() => {
    history.back();
  });
  let backRoute = null;
  try {
    backRoute = await ctx.poll(
      pageRouteSnapshot,
      [],
      (state) =>
        state.hash === "#/hot/hot-wood" && state.cards.length === 1 && state.cards[0] === "p1" && state.barVisible,
      { timeout: 5000, label: "history.back() 回到 #/hot/hot-wood" }
    );
  } catch (error) {
    console.log(`  history.back() 等待超时：${error.message}`);
    backRoute = await ctx.run(pageRouteSnapshot);
  }
  ctx.check(
    "深链：history.back() 后路由与页面同步",
    backRoute.hash === "#/hot/hot-wood" &&
      backRoute.cards.length === 1 &&
      backRoute.cards[0] === "p1" &&
      backRoute.barVisible,
    `hash=${backRoute.hash}，实际 [${backRoute.cards.join(",")}]`
  );
}

function pageHotBatchSnapshot() {
  const label = (document.querySelector("#hotBatchLabel")?.textContent ?? "").trim();
  const titles = [...document.querySelectorAll("#hotList .hot-item__title")].map((node) =>
    node.textContent.trim()
  );
  const firstTitle = (document.querySelector("#hotList .hot-item .hot-item__title")?.textContent ?? "").trim();
  const toasts = [...document.querySelectorAll("#toastRegion .toast")].map((node) =>
    node.textContent.trim()
  );
  return { label, titles, firstTitle, toasts };
}

function sameTitleSet(left, right) {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((title, index) => title === sortedRight[index]);
}

async function phaseSwapHotBatch(ctx) {
  console.log("\n-- 换一批热搜 --");
  // 深链测试最后停在 #/hot/hot-wood；先回到推荐，避免筛选影响热搜列表状态。
  await ctx.run(() => {
    location.hash = "#/";
  });
  let reset = null;
  try {
    reset = await ctx.poll(
      () => {
        const bar = document.querySelector("#feedFilterBar");
        return {
          hash: location.hash,
          barVisible: Boolean(bar) && bar.hidden === false && bar.offsetParent !== null,
          cards: document.querySelectorAll("#feedList [data-post-card]").length
        };
      },
      [],
      (state) => state.hash === "#/" && state.cards === 10 && state.barVisible === false,
      { timeout: 5000, label: "回到推荐流 #/" }
    );
  } catch (error) {
    console.log(`  回到推荐流超时：${error.message}`);
    reset = await ctx.run(() => ({
      hash: location.hash,
      barVisible: true,
      cards: document.querySelectorAll("#feedList [data-post-card]").length
    }));
  }
  ctx.check(
    "换一批：回到 #/ 后恢复推荐流",
    reset.hash === "#/" && reset.cards === 10,
    `hash=${reset.hash}，讨论=${reset.cards} 篇`
  );

  const before = await ctx.run(pageHotBatchSnapshot);
  await ctx.run(() => document.querySelector("#swapHotButton").click());
  let swapped = null;
  try {
    swapped = await ctx.poll(
      pageHotBatchSnapshot,
      [],
      (state) =>
        state.label === "第 2 批" &&
        state.titles.length === 8 &&
        state.firstTitle !== before.firstTitle &&
        state.toasts.some((text) => text.includes("第 2 批")),
      { timeout: 4000, interval: 100, label: "切换到第 2 批热搜" }
    );
  } catch (error) {
    console.log(`  切换到第 2 批热搜等待超时：${error.message}`);
    swapped = await ctx.run(pageHotBatchSnapshot);
  }
  ctx.check(
    "换一批：#hotBatchLabel 显示「第 2 批」",
    swapped.label === "第 2 批",
    `实际“${swapped.label}”`
  );
  ctx.check(
    "换一批：第一行热搜标题与第 1 批不同",
    swapped.titles.length === 8 && swapped.firstTitle !== before.firstTitle,
    `第 1 批“${before.firstTitle}” → 第 2 批“${swapped.firstTitle}”`
  );
  ctx.check(
    "换一批：切换时出现 toast 提示",
    swapped.toasts.some((text) => text.includes("第 2 批")),
    `toast：[${swapped.toasts.join(" | ")}]`
  );

  await ctx.run(() => document.querySelector("#swapHotButton").click());
  for (const expected of ["第 3 批", "第 4 批"]) {
    try {
      await ctx.poll(
        pageHotBatchSnapshot,
        [],
        (state) => state.label === expected,
        { timeout: 4000, interval: 100, label: `切换到${expected}热搜` }
      );
    } catch (error) {
      console.log(`  切换到${expected}热搜等待超时：${error.message}`);
    }
    await ctx.run(() => document.querySelector("#swapHotButton").click());
  }
  let restored = null;
  try {
    restored = await ctx.poll(
      pageHotBatchSnapshot,
      [],
      (state) => state.label === "第 1 批" && sameTitleSet(state.titles, before.titles),
      { timeout: 4000, interval: 100, label: "切回第 1 批热搜" }
    );
  } catch (error) {
    console.log(`  切回第 1 批热搜等待超时：${error.message}`);
    restored = await ctx.run(pageHotBatchSnapshot);
  }
  ctx.check(
    "换一批：循环 4 批后切回第 1 批且标题集合一致",
    restored.label === "第 1 批" && sameTitleSet(restored.titles, before.titles),
    `实际“${restored.label}”，标题 ${restored.titles.length} 条`
  );
}

export async function run(ctx) {
  await phaseDeepLinks(ctx);
  await phaseSwapHotBatch(ctx);
}
