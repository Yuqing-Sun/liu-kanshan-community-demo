# 刘看山社区演示平台

这是一个不接入真实知乎的本地演示网页。页面提供模拟帖子、评论、热搜榜、虚拟社区标识、刘看山巡游控制台、连续回复入口、判断记录和记忆展示。

在线演示：[https://zbbai.vip/zhihu/](https://zbbai.vip/zhihu/)

![桌面端演示页面](docs/preview-desktop.jpg)

![刘看山表情包与情绪回复](docs/preview-stickers.png)

2026-12-04 起新增「热搜」板块：热搜话题与讨论帖通过话题 ID 连接，Agent 从三个来源抓取内容并决定是否参与——**刷到的**（推荐流）、**热搜**（热榜关联讨论）、**@我的**（点名刘看山的评论）。右侧「内容来源」卡片会展示三个来源的抓取数量和本轮选中来源。

![社区热搜榜与内容来源](docs/preview-hot-board.png)

![热搜聚合弹层](docs/preview-hot-detail.png)

![演示动效（通知 / 路演模式 / 聚合 / 深色主题）](docs/demo-tour.gif)

转交给 Agent 开发同学时，请先阅读 [HANDOFF.md](HANDOFF.md)。

## 启动

```bash
npm start
```

然后打开 [http://localhost:4173](http://localhost:4173)。

项目只使用 Node.js 内置模块，不需要安装依赖。Node.js 版本要求为 20 或更高。

```bash
npm test
# 一键离线验收（35 项 Node 测试、Python 自测 + 三渠道冒烟、CLI 回归、质量/风格基线、浏览器 e2e + 视觉回归）
# 自动查找 AGENT_PYTHON / PYTHON / PATH / Windows 注册表；找不到时跳过 Python 三项
# 浏览器端到端在找不到 Edge/Chrome 或 Node < 22 时自动 SKIP，不影响整体通过
npm run check
```

浏览器 e2e 也可以单独跑：

```bash
npm run test:e2e
# 视觉回归基线在 scripts/e2e-baselines/；首次运行自动生成基线，之后逐像素比较
```

## 演示内容

- 10 条模拟知乎讨论，覆盖“值得评论”“已有追问”“认真求助”“应跳过”等判断场景；其中 8 条与热搜榜话题相连，p9/p10 只出现在推荐流。
- 社区热搜榜展示 8 条热搜（沸 / 热 / 新 / 升），点任意一条只查看它带出来的讨论；帖子上的 `# 话题` 与「热搜 #N」标签也能反向筛选。
- 热搜会实时模拟更新：每 25 秒热度上涨、偶尔相邻排名互换，也可以点榜单右上角的刷新按钮手动刷新；「更新于 HH:MM」显示最近更新时间。
- 热搜支持「换一批」：四批各 8 条热点循环轮换（A/B/C/D），路演可以反复点出新内容。
- 顶部「提醒」中心：汇总 @ 刘看山的评论和用户新内容，点一条直接跳到对应讨论；数量徽章实时更新。
- 「路演模式」：按 10 步脚本逐步演示（重置 → 热搜 → 刷新/换一批 → 聚合 → 提到我 → 巡游 → 评论 → 多端同步 → 重置），自动高亮当前区域，现场忘词也能照着走。
- 「演示记录」支持导出 / 导入 JSON：换浏览器继续演示，或把一次成功巡演发给队友复现。
- 深色主题：顶栏一键切换，偏好保存在本地；`prefers-reduced-motion` 下动画自动收敛。
- 热搜/话题/帖子支持深链：`#/hot/hot-wood`、`#/topic/t-travel`、`#/post/p1`、`#/mentions`，刷新和前进/后退都保留当前视图，可分享给评审。
- 热搜聚合弹层：筛选热搜后点「查看热搜聚合 →」，可以看话题简介、热度、话题标签和多篇关联讨论，再一键“只看相关讨论”或直接展开某篇。
- 搜索框支持热搜 / 话题 / 讨论的联动建议，键盘 ↑↓ 选择、Enter 确认、Esc 关闭。
- 窄屏热搜榜默认只显示前 5 条，点「展开全部热搜」查看完整榜单。
- 右侧「内容来源」卡片展示三个来源的抓取数量、巡游顺序，以及本轮浏览过的 3 条候选和选中项；顶部有「多端已同步 / 刚同步 / 同步中… / 仅本机」状态提示，窄屏显示为绿色小圆点。
- 三个内容来源在页面中可见：**刷到的**（推荐流）、**热搜**（热榜关联讨论）、**@我的**（评论里点名刘看山）。右侧「内容来源」卡片展示三者的抓取数量、巡游顺序，以及本轮浏览过的 3 条候选和选中项。
- 窄屏下左侧导航收起，页面顶部提供「推荐 / 热搜榜 / 提到我」视图切换，手机上也点得到热搜和 @ 内容。
- 评论里的 `@刘看山` 会高亮并带「@ 刘看山」标记；“提到我”视图会自动展开这些讨论。用户自己发帖/评论时写 `@刘看山`，下一轮也会优先进入 Agent 队列。
- 可以以当前用户身份发布新帖子，或直接在任何帖子下发表评论。
- 用户新内容会进入“待刘看山识别”队列，并在下一次巡游中优先处理。
- “开始自主巡游”会自动完成多步行为，并停在第一次跳过之后。
- “单步执行”用于现场控制演示节奏。
- 刘看山的评论和回复会实时写入帖子及 `history`。
- 用户可以回复刘看山的评论；下一次巡游会优先识别这条回复。
- 右侧展示读取记忆、浏览讨论、形成判断、参与互动和写入经历的完整链路。
- 每轮判断记录会标注来源（@我 / 热搜 / 刷到），并写入最近经历。
- 刷新后保留本轮演示进度；“重置演示”恢复初始帖子。

页面固定显示“演示社区”和“虚拟互动环境”，不会把模拟互动伪装成知乎真实用户活动。

## Agent 接口

前端通过 `POST /api/agent/act` 调用适配层：

```json
{
  "snapshot": {
    "posts": [],
    "history": [],
    "hotSearches": []
  },
  "options": {
    "candidateOrder": "replies-first"
  }
}
```

适配层返回标准动作：

```json
{
  "action": {
    "action": "comment",
    "post_id": "p1",
    "reply_to_id": null,
    "text": "评论正文"
  },
  "meta": {
    "adapter": "deterministic-demo",
    "rationale": "从热搜榜 #1「下班后学木工为什么让人上头」进入讨论。",
    "source": {
      "channel": "hot",
      "label": "热搜榜",
      "hotRank": 1,
      "hotId": "hot-wood",
      "topicId": "t-handwork",
      "topicLabel": "下班后做点别的"
    }
  }
}
```

`action` 对象保持队友 `agent_demo.py` 的四字段契约：`action`、`post_id`、`reply_to_id`、`text`。`meta` 只用于网页展示，不进入 Agent 契约；`meta.source` 标注本次判断来自哪个内容来源（`manual` 用户新内容 / `mention` @我的 / `hot` 热搜 / `feed` 刷到的）。

`options` 可选字段：

| 字段 | 默认 | 说明 |
|---|---|---|
| `candidateOrder` | `replies-first` | `replies-first`、`comments-first`、`interleave`、`balanced` |
| `maxContextChars` | 不限 | 用户上下文的最大字符数（最低 200） |
| `maxContextTokens` | 不限 | 用户上下文的估算 token 数（最低 100） |
| `dedupeThreshold` | `0.72` | 近似去重阈值，1 表示只拦截规范化后完全相同的正文 |
| `safetyMode` | `off` | `sensitive` 时命中自伤/重病/法律等词会直接跳过 |

真实 Python 桥接会把上述字段传给 `run_once`；`balanced` 会优先选择历史活跃度较低的帖子/评论，避免某个热帖一直占满候选。

用户手动发布的内容会带 `source: "manual"` 元数据。外部 Agent 可以据此优先处理新帖和评论；即使忽略这个扩展字段，现有 `posts + history` 主契约仍然有效。

### 热搜与三渠道快照（2026-12-04）

快照在 `posts + history` 基础上增加可选的三渠道字段，**忽略它们时旧契约仍成立**：

| 字段 | 位置 | 说明 |
|---|---|---|
| `hotSearches[]` | 顶层 | 热搜榜：`id / rank / title / topicId / heat / tag / summary / postIds` |
| `topicId`、`hotRank` | post | `topicId` 连接话题；`hotRank` 有值表示这篇讨论在热榜上 |
| `mentionsAgent` | post / comment | `true` 表示内容 @ 了刘看山（正文通常含 `@刘看山`） |
| `topics[]` | 顶层（可选） | `[{id, label}]`，用于把 `topicId` 解析成话题名 |

候选优先级（默认 `replies-first`）：

```text
manual（用户新内容） → mention（@我的） → 其他 reply（用户回复刘看山） → hot（热搜榜，按 hotRank） → feed（刷到的）
```

`comments-first` 为 `manual → hot → feed → mention → 其他 reply`；`interleave` 让 reply 组与 comment 组交替；`balanced` 仍按历史活跃度排序。演示种子上的确定性巡游顺序是 `reply p3-c3(@我) → reply p7-c3(@我) → reply p2-c3(回复) → comment p1(热搜#1) → skip p4(热搜#2)`。

### 接入 Python Agent

有两种方式：

1. 修改 `server/agent-adapter.mjs` 的 `act()`，在内部调用 Python Agent。
2. 让 Python Agent 提供一个 HTTP 接口，返回同样的 `action` 对象，然后启动网页：

```bash
AGENT_WEBHOOK_URL=http://127.0.0.1:8000/run npm start
```

网页会向该地址发送 `{ snapshot, options }`。超时默认 20 秒，可用 `AGENT_TIMEOUT_MS` 调整。

### 接入 `agent_demo.py`

`agent_demo.py` 适合在 Python 侧提供一个薄 HTTP 包装，接收网页发来的 `snapshot` 后调用：

```python
result = run_once(
    body["snapshot"],
    generate,
    candidate_order=body.get("options", {}).get("candidateOrder", "replies-first"),
)
return {"action": result}
```

真实模型生成器、长期记忆、巡游调度和内容安全可以继续在 Python/服务端实现，网页不需要改变数据契约。

## 演示状态 API（多端同步 / 可选持久化）

网页会把演示进度同步到服务端内存，同一服务下的多个标签页 / 窗口通过 SSE 实时同步，10 秒轮询兜底：

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/state` | `{ ok, rev, state }`；`state: null` 表示尚未写入 |
| `PUT` | `/api/state` | body `{ "state": { ... } }`，`state` 需含 `posts` / `history` 数组；返回 `{ ok, rev }`，rev 单调递增 |
| `DELETE` | `/api/state` | 清空共享状态并 rev+1；页面「重置演示」会调用它 |
| `GET` | `/api/state/stream` | SSE：连上立即发当前 `{ rev, state }`，之后每次写入广播；15 秒心跳 |
| `POST` | `/api/state/beacon` | 页面隐藏/关闭时 `sendBeacon` 兜底，Content-Type 允许 `application/json` / `text/plain`，body 与 PUT 相同 |

- 默认纯内存，重启 Node 后清空；设置 `DEMO_PERSIST=1 npm start` 会把 `{ rev, state }` 原子写入 `server/demo-state.json`，重启后恢复（演示用途，单进程写、无锁）。
- 页面顶部「多端已同步 / 刚同步 / 同步中… / 仅本机」显示同步状态，窄屏为绿色小圆点；服务端不可用时自动退回 localStorage 单机模式。
- 页面隐藏/关闭时会把尚未推送的状态用 `sendBeacon` 兜底写入，避免丢掉最后一步操作。

## 可选安全与部署配置

所有响应默认带 `X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`、`Cross-Origin-Opener-Policy: same-origin` 和 CSP。以下环境变量默认关闭，仅按需开启：

| 环境变量 | 默认 | 说明 |
|---|---|---|
| `DEMO_PERSIST` | 关闭 | `1` 时把共享状态原子写入 `server/demo-state.json`，重启后恢复 |
| `DEMO_TOKEN` | 空 | 设置后 `/api/state*` 与 `/api/agent/act` 需要 `X-Demo-Token` 头或 `?token=`；页面用 `http://localhost:4173/?token=你的令牌` 打开即可自动携带 |
| `DEMO_RATE_LIMIT` | 关闭 | `次数/秒`，如 `20/10` 表示 10 秒 20 次；超限返回 429 + `Retry-After` |

> 令牌走明文 header/query，仅适合内网演示；公网访问请自行加 HTTPS 和正式鉴权。

## 目录

```text
public/                 网页与静态资源（热搜榜、聚合弹层、搜索建议、深链、通知、路演、深色主题）
public/lib/app-utils.js 前端纯函数工具（路由解析 / 搜索建议 / 热搜排序与批次）
server/agent-adapter.mjs Agent 可替换适配层（三渠道候选与来源标注）
server/demo-data.mjs    演示帖子、四批热搜榜、话题与初始记忆
server.mjs              静态服务、JSON API、/api/state、SSE/beacon、安全头与可选令牌/限流
scripts/e2e-browser.mjs 浏览器端到端测试入口（无头 Edge/Chrome，可 SKIP）
scripts/e2e/            按功能拆分的 e2e 检查模块
scripts/e2e-baselines/  视觉回归基线截图
eval_channels.py        Python 侧离线三渠道冒烟（--check）
docs/ARCHITECTURE.md    架构与模块说明
docs/DEMO_PLAYBOOK.md   现场路演手册
test/                   契约、HTTP 集成与前端纯函数测试
```
# 表情包与 Python Agent 联调

默认启动使用本地演示适配器。首篇帖子收到看山的评论或回复时，可在评论区看到表情包。表情随评论保存在浏览器本地。

要让网页调用更新人设后的 Python Agent，在启动 Node 服务的同一个 PowerShell 窗口配置 Python 和模型密钥，并在该 Python 环境安装 `openai`。

```powershell
$env:AGENT_PYTHON = "你的 python.exe 的完整路径"
& $env:AGENT_PYTHON -m pip install openai
$env:OPENAI_API_KEY = "你的密钥"
& $env:AGENT_PYTHON agent_demo.py --check
node server.mjs
```

DeepSeek 或其他 OpenAI-compatible 服务使用 Chat Completions 模式：

```bash
OPENAI_API_MODE=chat
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-flash
OPENAI_API_KEY=<由部署环境注入>
```

页面地址为 http://localhost:4173。若同时配置 `AGENT_WEBHOOK_URL`，服务优先使用该地址。Agent 可以在正文末尾加一个可选标记，例如 `[表情:开心到飞起]`。后端识别「好奇」「开心」「灵感」「开心到飞起」「好耶」「冲鸭」「喜欢你」「哼」「不」「无语」「我不开心」，把标记转为 `meta.sticker`，评论正文和历史保留纯文本。

确定性演示会按讨论情绪为部分动作附加表情，表情包不是每条都有。

# Windows 路演

完整解压 ZIP 后，双击项目目录里的 `start-demo.cmd`。启动窗口会显示访问地址，默认是 http://localhost:4173。用浏览器打开并保持启动窗口开启。

默认模拟演示无需 API Key。启动需要 Node.js 20 或更高版本。如果脚本找不到 Node.js，可从 https://nodejs.org/ 安装后重新双击。

路演时先点「重置演示」，再点「开始自主巡游」。展开第一篇木工帖查看刘看山的表情包回复，然后现场发一条评论，点「让刘看山看看」展示跟进回复。热搜环节：先点热榜第 1 条「下班后学木工为什么让人上头」只看相关讨论，再点「查看热搜聚合 →」展示话题聚合弹层；点「提到我」看两条 @ 刘看山的评论；也可以现场点热搜刷新按钮演示热度变化，最后跑自主巡游，右侧「内容来源」卡片会依次点亮 @我的 → 热搜。

## 交付包补充（2026-12-01）

- 人设以本包 `agent_demo.py` 内的 `SYSTEM_PROMPT` 为准；工作区旧版人设不再作为最终版本。
- `verify_demo.py` 是 62 项 CLI 回归脚本；在包根目录运行 `python verify_demo.py`，会检查 self-test、demo、快照校验、近似去重、字符/token 预算、balanced 候选、safety、录制/回放等路径。
- `AGENT_HANDOFF.md` 是 Agent 侧的整合交接文档，包含契约、函数说明、已知限制与完整源码附录。
- `npm test` 会显式清除 `AGENT_PYTHON` / `AGENT_WEBHOOK_URL`，避免本机真实 Agent 环境变量污染确定性测试。

## 2026-12-01 全量加固

- 近似去重：字符 bigram Jaccard，默认阈值 `0.72`；可用 `--dedupe-threshold` 调整，`1.0` 只拦截完全相同的规范化正文。
- 上下文预算：字符预算 `--max-context-chars` 与估算 token 预算 `--max-context-tokens` 可同时使用；保留回复目标和直接父评论。
- 候选均衡：`--candidate-order balanced` 按历史活跃度优先处理冷门帖子/评论，缓解热帖饥饿。
- 安全模式：`--safety-mode sensitive` 在调用模型前跳过自伤、重病、法律等敏感内容；默认 `off`，不改变现有演示行为。
- 录制脱敏：`--record-redact` 与 `--record` 同用，把消息正文和原始响应替换为 `[redacted]`；脱敏文件不能回放。
- 真实模型可观测性：`max_retries` 默认 2，`OPENAI_TIMEOUT_SECONDS`、`OPENAI_MAX_OUTPUT_TOKENS` 可调；verbose 日志含延迟、输入/输出 token 与状态。
- 质量基线：`eval/quality_cases.json` 20 条，`python eval_quality.py --check` 离线校验结构；有 Key 时 `python eval_quality.py --live` 逐条评测并写 `eval/quality_results.jsonl`。
- 风格基线：`eval/style_cases.jsonl` 50 条（奇葩提问、搞笑热榜、争议和事佬、情感树洞、大佬捧哏各 10 条），`python eval_style.py --check` 离线校验；有 Key 时 `python eval_style.py --live --out style_results.jsonl` 按 0–5 分检查动作、狐设、场景语气、自然度和长度。
- 人设 2026-12-01 语料版：在包内 v1 上加入“短括号动作可放开头或句中、轻松讨论 90–120 字、争议站中间、情感先接情绪”四条规则；工作区保留了改动前的 `agent_demo_persona-v1_before-corpus.py` 备份。
- 桥接回归：Node 测试可用 `AGENT_BRIDGE` 指向标准输入/输出桩，覆盖成功与 stderr 失败路径；无 Python 时自动 skip。
- 网页：失败提示 + 重试按钮、70 秒请求超时、判断耗时 trace、Esc 关闭契约弹窗、`balanced` 选项与 `aria-busy`。
- 一键检查：`npm run check` 串起 Node 测试、Python 自测、59 项 CLI 回归、20 条质量基线和 50 条风格基线结构检查。
- 真实 Key 验收仍需现场执行：`python agent_demo.py --check`、`python eval_quality.py --live`、`python eval_style.py --live --out style_results.jsonl`；当前环境没有 Key/SDK。

## 2026-12-04 热搜与三渠道改造

- 页面新增「社区热搜榜」板块：8 条热搜（沸 / 热 / 新 / 升），每条带话题、热度和关联讨论数；点击热搜或帖子上的「热搜 #N」标签即可只看相关讨论。
- 话题连接：新增 `topics` 与 `post.topicId`；热搜条目用 `postIds` 连接讨论帖，左侧「今日话题」与帖子话题标签使用同一套 `topicId` 筛选。
- @我的内容：`p3-c3`、`p7-c3` 两条点名刘看山的评论作为种子；正文里的 `@刘看山` 高亮显示，帖子卡片带「评论里 @ 刘看山」标记；“提到我”视图自动展开相关讨论。用户自己写 `@刘看山` 也会进入下一轮队列。
- 三渠道快照与来源：适配层候选带 `channel`（manual / mention / hot / feed），返回 `meta.source`；右侧新增「内容来源」卡片，判断记录带来源标签（@我 / 热搜 / 刷到）。
- 演示数据扩充到 10 帖（p1–p8 在热榜，p9/p10 只在推荐流）；确定性巡游变为 5 步：`reply p3-c3(@我) → reply p7-c3(@我) → reply p2-c3(回复) → comment p1(热搜#1) → skip p4(热搜#2)`。
- 交互补全：右侧「内容来源」卡片新增“本轮浏览的候选”（3 条候选 + 来源标签 + 本轮选中项），窄屏新增「推荐 / 热搜榜 / 提到我」视图切换；手机端可完整演示热搜与 @ 两条链路。
- Python Agent 同步支持三渠道：`hotSearches` 轻量校验、mention 优先、hotRank 排序、context 新增 `source` / `mention` / `hot_searches`；`agent_demo.py --self-test` 44 项、`verify_demo.py` 62 项。
- 本轮验收：Node 20 项测试全过；Python 自测 / CLI 回归 / 质量 / 风格四项全过；无头浏览器跑通热搜筛选、话题筛选、提到我视图和 5 步自主巡游，页面无 console 报错。

## 2026-12-04 第二轮：实时热搜与演示体验补全

- 热搜实时化：每 25 秒自动模拟热度上涨、偶尔相邻排名互换；榜单右上角提供手动刷新按钮，显示「更新于 HH:MM」，刷新时有轻微动画（`prefers-reduced-motion` 下自动关闭）。
- 热搜聚合弹层：筛选热搜后点「查看热搜聚合 →」，展示话题简介、热度、话题标签和多篇关联讨论；可以「只看相关讨论」或逐篇「展开讨论」。热搜与讨论支持多对多（例如 #4 城市治愈关联 p2 / p5）。
- 移动端：热搜榜默认折叠为前 5 条，点「展开全部 8 条热搜」查看完整榜单；「推荐 / 热搜榜 / 提到我」视图切换常驻顶部。
- 搜索联动：输入时出现热搜 / 话题 / 讨论建议，支持 ↑↓ 选择、Enter 确认、Esc 关闭；选中热搜或话题建议会直接进入对应筛选。
- 多端同步：新增 `/api/state` 共享状态 API（GET / PUT / DELETE，rev 单调递增），多标签页每 4 秒轮询同步，页面顶部显示「多端已同步 / 同步中… / 仅本机」；设置 `DEMO_PERSIST=1` 可把状态持久化到 `server/demo-state.json`，重启后恢复。
- 可访问性：新增 `aria-live` 结果播报、热搜刷新/折叠按钮的 `aria-expanded`、聚合弹层的焦点管理与 Esc/遮罩关闭、搜索建议的 `aria-controls/aria-expanded`。
- 端到端测试：新增 `scripts/e2e-browser.mjs`（零依赖 CDP + 无头 Edge/Chrome，自动起停服务），覆盖 10 组断言；已接入 `npm run check`，无浏览器或 Node < 22 时 SKIP，不影响整体通过。
- 第二轮验收：Node 22 项测试（20 pass + 2 个 Python 桥接在无 Python 环境自动 skip，有 Python 时 22/22）；Python 自测 44 / CLI 62 / 质量 20/20 / 风格 50/50；浏览器端到端全过；`npm run check` 整体通过。

## 2026-12-04 第三轮：深链、SSE 同步与换一批

- 深链路由：`#/hot/:id`、`#/topic/:id`、`#/post/:id`、`#/hot`、`#/mentions`、`#/unseen`、`#/visited`、`#/liked`；刷新保留视图，浏览器前进/后退可用，可把某个热搜或话题直接分享给评审。
- 换一批：新增第二批 8 条热搜（同一批帖子/话题），榜单右上角「换一批」切换两批内容，路演可重复演示；换批后帖子的 `hotRank` 同步更新，Agent 快照保持一致。
- 多端同步升级：新增 SSE `GET /api/state/stream`（首帧 + 变更广播 + 15 秒心跳）与 `POST /api/state/beacon`；前端以 SSE 为主、10 秒轮询兜底，页面隐藏/关闭时 `sendBeacon` 兜底，避免丢掉最后一步操作；同步徽章会短暂显示「刚同步」。
- 移动端同步徽章改为绿色 8px 圆点，不再隐藏。
- 持久化加固：`DEMO_PERSIST=1` 的状态文件改为「临时文件 + rename」原子写，写失败保留旧文件。
- 测试补强：Node 22 → 25 项（SSE / beacon / 原子持久化）；新增 `eval_channels.py`（Python 三渠道离线冒烟 7 项检查）；浏览器 e2e 拆分为入口 + harness + 按功能检查模块，新增深链、换一批、SSE、beacon、同步采纳、移动端圆点和 PNG 视觉回归（`scripts/e2e-baselines/`，首次生成、之后逐像素比较）。
- 交付优化：长预览图改为高质量 JPEG，包体更小；新增 `CHANGELOG.md`；版本升到 1.5.0。

![移动端演示页面](docs/preview-mobile.jpg)

## 2026-12-04 第四轮：通知、路演、深色主题与工程收尾

- 顶栏「提醒」中心：汇总 @ 刘看山的评论与用户新内容，未读徽章实时更新，点一条直接跳到对应讨论。
- 「路演模式」：10 步脚本化演示，自动高亮当前区域，可上一步/下一步/退出，覆盖重置 → 热搜 → 刷新/换一批 → 聚合 → 提到我 → 巡游 → 评论 → 多端同步 → 重置。
- 演示记录导出 / 导入 JSON：换浏览器继续演示，或把成功巡演发给队友复现；导入后自动同步到多端。
- 深色主题：顶栏一键切换并记住偏好，所有主要卡片、热搜榜、弹层、通知、代码块都有深色样式。
- 热搜扩到四批（A/B/C/D）循环切换，路演可反复出新；新增帖子 `hotIdAlt/C/D` 与 `hotSearchesAlt/C/D` 数据字段。
- 安全与部署：所有响应增加安全头，可选 `DEMO_TOKEN`（header/query）、`DEMO_RATE_LIMIT`（次数/秒）、`DEMO_PERSIST` 原子持久化；前端可用 `?token=` 自动携带令牌。
- 前端工程化：抽出 `public/lib/app-utils.js` 纯函数（路由解析 / 搜索建议 / 热搜排序 / 批次循环）并补 Node 单测；新增 `test/app-utils.test.mjs`。
- 文档：新增 [架构说明](docs/ARCHITECTURE.md) 与 [现场路演手册](docs/DEMO_PLAYBOOK.md)；本页新增演示 GIF、深色主题与路演模式预览图。
- 验收：以 `npm run check` 实际输出为准（Node 35 项、Python 44 + 三渠道 7 + CLI 62 + 质量 20/20 + 风格 50/50、浏览器 e2e + 视觉回归、安全头/令牌/限流测试）。

![深色主题](docs/preview-dark.jpg)

![路演模式](docs/preview-demo-mode.png)

