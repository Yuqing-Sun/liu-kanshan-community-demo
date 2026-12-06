#!/usr/bin/env node
/**
 * 刘看山社区演示平台 · 浏览器端到端测试入口（可入库，零第三方依赖）。
 *
 * 结构：
 * - scripts/e2e-browser.mjs      入口：定位浏览器、启动 server/浏览器、串起检查模块、汇总、清理
 * - scripts/e2e/harness.mjs      CDP/浏览器/服务端/断言/轮询/PNG 解码与像素比较/隔离页面与辅助 server/清理
 * - scripts/e2e/checks-core.mjs  首页、通知中心、深色主题、演示记录（弹窗/导出/导入）、路演模式、
 *                                热搜实时/聚合、话题、提到我、搜索建议、自主巡游、移动端
 * - scripts/e2e/checks-a11y.mjs  可访问性：图片 alt、按钮/表单可读名称、无重复 id、弹窗 aria-labelledby、通知 aria-expanded
 * - scripts/e2e/checks-routes.mjs 深链（#/hot #/topic #/post）刷新/后退、4 批热搜循环「换一批」
 * - scripts/e2e/checks-sync.mjs  共享状态 API、SSE、beacon、页面同步采纳、安全响应头、DEMO_TOKEN 令牌模式、移动端 8px 圆点
 * - scripts/e2e/checks-visual.mjs PNG 视觉回归（基线 scripts/e2e-baselines/）
 *
 * 环境：
 * - E2E_BROWSER：指定浏览器可执行文件（优先于默认 Edge/Chrome 路径与 PATH）
 * - E2E_VISUAL=0：跳过视觉回归（默认开启）
 * - 需要 Node >= 22 提供全局 WebSocket；找不到浏览器或 Node < 22 时 SKIP（退出码 2）。
 *
 * 执行顺序：共享状态 API → 打开页面 → 视觉回归（首跑生成基线）→ 核心交互（通知/主题/记录/路演/导入 + 旧功能）
 *          → a11y → 深链/换一批 → SSE/beacon/同步采纳 → 安全头 → 令牌模式 → 移动端 → 移动端同步圆点 → 页面异常检查。
 * 视觉回归在页面首次加载、任何交互之前截图，保证基线可重复。
 *
 * 退出码：0 全部断言通过；1 存在失败或运行异常；2 环境不满足（SKIP，不算失败）。
 */

import * as checksA11y from "./e2e/checks-a11y.mjs";
import * as checksCore from "./e2e/checks-core.mjs";
import * as checksRoutes from "./e2e/checks-routes.mjs";
import * as checksSync from "./e2e/checks-sync.mjs";
import * as checksVisual from "./e2e/checks-visual.mjs";
import { E2EContext, findBrowser, skip } from "./e2e/harness.mjs";

async function main() {
  if (typeof globalThis.WebSocket !== "function") {
    skip("当前 Node 没有全局 WebSocket（需要 Node >= 22 才有内置 WebSocket）");
  }
  const browserPath = findBrowser();
  if (!browserPath) {
    skip("未找到可用浏览器（可用 E2E_BROWSER 指定 Edge/Chrome 可执行文件路径）");
  }
  console.log(`浏览器：${browserPath}`);
  console.log(`Node：${process.version}（全局 WebSocket 可用）`);

  const ctx = new E2EContext();
  ctx.browserPath = browserPath;
  let exitCode = 1;
  try {
    await ctx.startServer();
    // 第 8 组共享状态 API 放在页面加载前，避免页面自身的同步写入干扰 rev 断言。
    await checksSync.runStateApiChecks(ctx);

    await ctx.startBrowser();
    await ctx.gotoApp();

    // 视觉回归在首次加载、任何交互之前截图；基线不存在时生成基线，第二次运行走比较分支。
    if (checksVisual.enabled()) {
      await checksVisual.run(ctx);
    } else {
      console.log("\nSKIP 视觉回归（E2E_VISUAL=0）");
    }

    await checksCore.runDesktop(ctx);
    await checksA11y.run(ctx);
    await checksRoutes.run(ctx);
    await checksSync.runLiveChecks(ctx);
    await checksSync.runSecurityHeaderChecks(ctx);
    await checksSync.runTokenModeChecks(ctx);
    await checksCore.runMobile(ctx);
    await checksSync.runMobileBadgeCheck(ctx);
    checksCore.checkNoPageErrors(ctx);

    exitCode = ctx.report();
  } catch (error) {
    const message = error instanceof Error ? error.stack ?? error.message : String(error);
    console.error(`FAIL 浏览器端到端执行异常：${message}`);
    ctx.check("浏览器端到端执行异常", false, error instanceof Error ? error.message : String(error));
    exitCode = ctx.report();
  } finally {
    await ctx.cleanup();
  }
  console.log(exitCode === 0 ? "\n浏览器端到端全部通过。" : "\n浏览器端到端存在失败。");
  process.exit(exitCode);
}

await main();
