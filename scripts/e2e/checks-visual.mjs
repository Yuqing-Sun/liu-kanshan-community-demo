/**
 * PNG 视觉回归：
 * - 用 Page.captureScreenshot 的 clip 分别截 `#hotBoard` 与 `.source-card`；
 * - 基线存 scripts/e2e-baselines/（首跑生成并打印 VISUAL BASELINE CREATED，仍算通过）；
 * - 已有基线时用轻量 PNG 解码（node:zlib inflate + 反 filter）做像素比较，
 *   差异像素占比 < 0.5% 视为通过。
 *
 * 视觉回归默认开启；设置 E2E_VISUAL=0 可跳过。
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { baselineDir, comparePng, decodePng, readBaseline, writeBaseline } from "./harness.mjs";

const CASES = [
  { selector: "#hotBoard", file: "hot-board.png", label: "热搜榜（#hotBoard）" },
  { selector: ".source-card", file: "source-card.png", label: "来源卡片（.source-card）" }
];

export function enabled() {
  return process.env.E2E_VISUAL !== "0";
}

/** 冻结动画/过渡，避免热搜榜上的呼吸圆点等动画让截图不可重复。 */
async function freezeAnimations(ctx) {
  await ctx.run(() => {
    if (!document.querySelector("#e2e-visual-freeze")) {
      const style = document.createElement("style");
      style.id = "e2e-visual-freeze";
      style.textContent =
        "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}";
      document.head.appendChild(style);
    }
    window.scrollTo(0, 0);
  });
  await ctx.sleep(250);
}

function formatPercent(ratio) {
  return `${(ratio * 100).toFixed(3)}%`;
}

export async function run(ctx) {
  console.log("\n-- 视觉回归（PNG 基线） --");
  await freezeAnimations(ctx);
  for (const item of CASES) {
    let screenshot = null;
    try {
      screenshot = await ctx.captureElement(item.selector);
    } catch (error) {
      ctx.check(`视觉回归：${item.label} 截图成功`, false, error.message);
      continue;
    }
    let size = null;
    try {
      size = decodePng(screenshot);
    } catch (error) {
      ctx.check(`视觉回归：${item.label} 截图可解码`, false, error.message);
      continue;
    }
    const baselineFile = join(baselineDir, item.file);
    const meta = `${size.width}x${size.height}，${screenshot.length} bytes`;
    if (!existsSync(baselineFile)) {
      writeBaseline(item.file, screenshot);
      console.log(`VISUAL BASELINE CREATED ${item.file}（${meta}）`);
      ctx.check(
        `视觉回归：${item.label} 基线已生成（首跑，${item.file}）`,
        true,
        meta
      );
      continue;
    }
    let comparison = null;
    try {
      comparison = comparePng(readBaseline(item.file), screenshot);
    } catch (error) {
      ctx.check(`视觉回归：${item.label} 像素比较`, false, error.message);
      continue;
    }
    console.log(
      `VISUAL COMPARE ${item.file}（${meta}）：差异像素 ${
        comparison.diffPixels ?? "n/a"
      }/${comparison.totalPixels ?? "n/a"}，占比 ${
        comparison.diffPixels == null ? "n/a" : formatPercent(comparison.ratio)
      } → ${comparison.ok ? "PASS" : "FAIL"}`
    );
    ctx.check(
      `视觉回归：${item.label} 与基线差异像素 < 0.5%`,
      comparison.ok,
      comparison.reason
        ? `${comparison.reason}（差异 ${comparison.diffPixels}/${comparison.totalPixels}，${formatPercent(comparison.ratio)}）`
        : `差异 ${comparison.diffPixels}/${comparison.totalPixels}（${formatPercent(comparison.ratio)}）`
    );
  }
}
