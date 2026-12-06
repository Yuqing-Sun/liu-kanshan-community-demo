/**
 * 一键离线验收：Node 测试 + Python 自测/三渠道冒烟 + CLI 验证 + 质量/风格基线结构检查 + 浏览器 e2e。
 * 用法：npm run check
 * Python 优先取 AGENT_PYTHON，其次 PYTHON、PATH，最后 Windows 注册表 InstallPath。
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function pythonWorks(command) {
  const result = spawnSync(command, ["--version"], { encoding: "utf8" });
  return !result.error && result.status === 0;
}

function registryPython() {
  if (process.platform !== "win32") return null;
  const keys = [
    "HKCU\\Software\\Python\\PythonCore",
    "HKLM\\Software\\Python\\PythonCore",
    "HKLM\\Software\\WOW6432Node\\Python\\PythonCore"
  ];
  for (const key of keys) {
    const result = spawnSync("reg.exe", ["query", key, "/s"], { encoding: "utf8" });
    if (result.error || result.status !== 0) continue;
    const candidates = [];
    for (const match of result.stdout.matchAll(/InstallPath\s+REG_SZ\s+(.+)/g)) {
      candidates.push(join(match[1].trim(), "python.exe"));
    }
    for (const match of result.stdout.matchAll(/ExecutablePath\s+REG_SZ\s+(.+)/g)) {
      candidates.push(match[1].trim());
    }
    for (const candidate of candidates) {
      if (existsSync(candidate) && pythonWorks(candidate)) return candidate;
    }
  }
  return null;
}

function resolvePython() {
  const candidates = [
    process.env.AGENT_PYTHON,
    process.env.PYTHON,
    "python3",
    "python"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (pythonWorks(candidate)) return candidate;
  }
  return registryPython();
}

const python = resolvePython();
const env = {
  ...process.env,
  PYTHONIOENCODING: "utf-8"
};
delete env.OPENAI_API_KEY;
if (python) env.AGENT_PYTHON = python;

function run(label, command, args) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: "inherit"
  });
  if (result.error) {
    console.error(`${label} 无法启动：${result.error.message}`);
    return false;
  }
  if (result.status !== 0) {
    console.error(`${label} 失败，exit ${result.status}`);
    return false;
  }
  return true;
}

if (!existsSync(resolve(root, "agent_demo.py"))) {
  console.error("找不到 agent_demo.py；请在项目根目录运行 npm run check");
  process.exit(1);
}

const steps = [["Node 测试", process.execPath, ["--test"]]];
if (python) {
  steps.push(
    ["Python 自测", python, ["agent_demo.py", "--self-test"]],
    ["三渠道冒烟", python, ["eval_channels.py", "--check"]],
    ["CLI 验证", python, ["verify_demo.py"]],
    ["质量基线结构", python, ["eval_quality.py", "--check"]],
    ["风格基线结构", python, ["eval_style.py", "--check"]]
  );
} else {
  console.warn("\n== Python 检查 ==");
  console.warn("找不到可用的 Python，已跳过 self-test / verify / eval。");
  console.warn("如需完整检查，请设置 AGENT_PYTHON 指向 python.exe。");
}

for (const [label, command, args] of steps) {
  if (!run(label, command, args)) {
    process.exit(1);
  }
}

// 浏览器端到端：入口 scripts/e2e-browser.mjs 会真实启动 server.mjs + 无头浏览器，
// 跑核心交互、深链、SSE/beacon/同步采纳、移动端与 PNG 视觉回归（基线 scripts/e2e-baselines/）。
// 退出码 0 = 通过；2 = SKIP（找不到浏览器 / Node 无全局 WebSocket），不算失败；其他 = 失败。
console.log("\n== 浏览器端到端 ==");
const e2e = spawnSync(process.execPath, [resolve(root, "scripts", "e2e-browser.mjs")], {
  cwd: root,
  env,
  stdio: "inherit"
});
let e2eSkipped = false;
if (e2e.error) {
  console.error(`浏览器端到端无法启动：${e2e.error.message}`);
  process.exit(1);
} else if (e2e.status === 2) {
  e2eSkipped = true;
  console.warn("浏览器端到端已跳过（退出码 2）：未找到可用浏览器或 Node 缺少全局 WebSocket。");
} else if (e2e.status !== 0) {
  console.error(`浏览器端到端失败，exit ${e2e.status}`);
  process.exit(1);
}

if (python) {
  console.log(
    e2eSkipped ? "\n全部离线检查通过（浏览器端到端已跳过）。" : "\n全部离线检查通过（含浏览器端到端）。"
  );
} else {
  console.log(
    e2eSkipped
      ? "\nNode 检查通过；Python 与浏览器端到端检查已跳过。"
      : "\nNode 检查通过；Python 检查已跳过。"
  );
}
console.log("真实模型验收：设置 OPENAI_API_KEY 后运行");
console.log("  python agent_demo.py --check");
console.log("  python eval_quality.py --live");
console.log("  python eval_style.py --live --out style_results.jsonl");
