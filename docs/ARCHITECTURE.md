# 刘看山社区演示平台 · 架构说明

> 一份给「第一次接手这个项目的新同学」看的架构文档。
> 读法：先看第 1 章 10 分钟地图，再按需跳到数据模型、Agent 契约、多端同步、测试和部署。
>
> 本文只描述**稳定的模块边界与数据契约**。测试数量、测试通过项、页面按钮位置、热搜批次数量这类会随迭代变化的信息，一律以 `npm run check` 的实际输出和当前 `public/` 代码为准，本文不写死。

---

## 1. 10 分钟地图

### 1.1 一句话定位

这是一个**不接入真实知乎、可完全离线运行**的本地演示网页：页面模拟社区帖子、评论、热搜榜、用户发帖与评论，刘看山 Agent 读取网页打包的「快照」，返回一条 `comment` / `reply` / `skip` 动作，网页负责执行动作、展示来源、记忆和判断过程。

项目零第三方运行依赖，只用 Node.js 内置模块；Python Agent 与 Python 评测是**可选**链路。

### 1.2 运行时拓扑

```text
┌──────────────────────────── 浏览器（public/）────────────────────────────┐
│ index.html  页面结构（顶部栏 / 热搜榜 / 发布区 / 右侧 Agent 控制台 / 弹层）│
│ app.js      状态管理、渲染、事件、深链路由、多端同步、Agent 调用           │
│ lib/app-utils.js  纯函数：路由解析、热搜排序与批次轮换、搜索建议           │
│ styles.css  三栏响应式布局 + 深色主题；assets/ 为刘看山素材               │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ fetch JSON（bootstrap / agent/act / state）
                │ SSE（/api/state/stream）+ sendBeacon（/api/state/beacon）
                ▼
┌──────────────────────── Node 平台服务（server.mjs）──────────────────────┐
│ 静态文件服务 + /api/health + /api/bootstrap + /api/agent/act              │
│ 共享状态：GET/PUT/DELETE /api/state + SSE + beacon + 可选文件持久化       │
│ 安全：安全响应头 + 可选 DEMO_TOKEN + 可选 DEMO_RATE_LIMIT                 │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ act(snapshot, options)
                ▼
┌──────────────── Agent 适配层（server/agent-adapter.mjs）──────────────────┐
│ 默认：确定性本地演示适配器（三渠道候选、meta.source、演示文案与表情）      │
│ 可选：AGENT_PYTHON  → 子进程 stdin/stdout → server/python-agent.py        │
│       AGENT_WEBHOOK_URL → 外部 HTTP Agent 服务                            │
│ 真实模型：agent_demo.py（run_once + SYSTEM_PROMPT + 去重/预算/安全/评测）  │
└──────────────────────────────────────────────────────────────────────────┘
```

### 1.3 三条线要分清

1. **数据线**：种子数据（`server/demo-data.mjs`）→ 浏览器状态 `state` → 快照 `snapshotForAgent()` → `POST /api/agent/act` → 动作 → 写回帖子/评论/`history`。
2. **两种接入方式**：默认确定性演示适配器（不需要任何 Key）；配置 `AGENT_PYTHON` 或 `AGENT_WEBHOOK_URL` 后切换为真实/外部 Agent（本地 Python 或外部 HTTP），前端无需改动。
3. **两套「状态」**：浏览器用 `localStorage` 保存单机进度；Node 服务用内存里的共享状态（`/api/state` + SSE）做多标签页同步。两者内容相同，服务端状态优先。

### 1.4 快速跑起来

```bash
# 环境要求：Node.js 20 或更高，无需 npm install
npm start          # 等价于 node server.mjs，默认 http://localhost:4173
npm test           # Node 单元/集成测试（node --test）
npm run test:e2e   # 只跑无头浏览器 e2e（找不到浏览器或 Node < 22 时 SKIP）
npm run check      # 一键离线验收：Node + Python（可选）+ 浏览器 e2e
```

Windows 路演可以直接双击项目根目录的 `start-demo.cmd`，它会自动找 Node 并启动 `server.mjs`。

**建议的 10 分钟读代码路线**：

| 顺序 | 文件 | 看什么 |
|---|---|---|
| 1 | `server/demo-data.mjs` | `seedState` 的形状：posts / comments / hotSearches / topics / history |
| 2 | `public/app.js` | `snapshotForAgent()` → `requestAgentAction()` → `applyAgentAction()` 这三个函数串起整条数据线 |
| 3 | `server/agent-adapter.mjs` | `act()`、`collectCandidates()`：三渠道候选是怎么排出来的 |
| 4 | `server.mjs` | 路由表与 `/api/state` + SSE 的实现 |
| 5 | `agent_demo.py`（可选） | `run_once()`：Python 侧的同构实现 |
| 6 | `scripts/check.mjs` / `scripts/e2e-browser.mjs` | 验收是怎么跑的、哪些环境会跳过 |

---

## 2. 目录与模块职责

### 2.1 目录树（只列交付相关内容）

```text
README.md                    面向使用者的功能说明与启动方式
HANDOFF.md                   平台侧交接说明（验收路径、API、已知限制）
AGENT_HANDOFF.md             Agent 侧整合交接（契约、函数、源码附录）
CHANGELOG.md                 版本更新日志
package.json                 零依赖脚本入口（start / test / test:e2e / check）
agent_demo.py                Python Agent 单文件实现（CLI + 可导入 run_once）
verify_demo.py               Python CLI 端到端回归脚本
eval_channels.py             Python 三渠道离线冒烟评测（--check）
eval_quality.py              质量基线结构检查 / 真实模型评测（--check / --live）
eval_style.py                风格基线结构检查 / 打分 / 真实模型评测
eval/                        质量与风格基线数据（JSON / JSONL）
fixtures/                    请求/响应示例（用户发帖、用户评论、热搜+@我）
public/                      网页与静态资源
  index.html                 页面结构（顶部栏、热搜榜、发布区、右侧控制台、弹层）
  app.js                     页面主逻辑（见 2.3）
  lib/app-utils.js           前端纯函数（路由、热搜排序/批次、搜索建议），可被 Node 单测
  styles.css                 视觉、响应式断点、深色主题
  assets/                    刘看山头像、表情包、贴纸
server.mjs                   静态服务 + JSON API + /api/state + SSE + beacon + 安全
server/agent-adapter.mjs     Agent 唯一适配入口（三渠道候选、meta.source、external bridge）
server/demo-data.mjs         演示种子数据（帖子、评论、话题、多批热搜、初始 history）
server/python-agent.py       stdin/stdout Python 桥接脚本
scripts/check.mjs            一键离线验收编排
scripts/e2e-browser.mjs      浏览器 e2e 入口（零依赖 CDP）
scripts/e2e/harness.mjs      e2e 公共工具（浏览器/server 启停、CDP、断言、PNG 比较）
scripts/e2e/checks-*.mjs     按功能拆分的 e2e 检查模块
scripts/e2e-baselines/       视觉回归基线 PNG
test/                        Node 测试（契约、适配层、HTTP 集成、前端纯函数、Python 桥接）
docs/                        预览截图 + 本文档 + 路演手册
```

### 2.2 模块职责一览

| 模块 | 职责 | 不该做的事 |
|---|---|---|
| `public/` | 生成快照、执行动作、渲染与交互、深链路由、多端同步展示、路演辅助 UI | 直接调用模型 / 持有 API Key |
| `server.mjs` | 静态文件、JSON API、共享状态、SSE/beacon、可选持久化与安全开关 | 不做业务判断、不实现 Agent 策略 |
| `server/agent-adapter.mjs` | 选择「本地演示 / Python 桥接 / 外部 HTTP」并把结果规范化为四字段动作 + `meta` | 不直接操作 DOM、不改网页状态 |
| `server/demo-data.mjs` | 提供确定性的演示种子数据 | 不保存运行期进度 |
| `agent_demo.py` | 真实模型/模拟模型的 Agent 实现：候选、上下文、去重、预算、安全、录制回放 | 不负责网页渲染与状态持久化 |
| `server/python-agent.py` | 一次 stdin 请求 → 一次 stdout 动作的桥接 | 不含业务逻辑 |
| `scripts/` | 验收：Node/Python/e2e/视觉回归编排 | 不参与运行时页面逻辑 |
| `test/`、`fixtures/`、`eval*` | 契约与质量回归 | — |

### 2.3 前端模块（public/）

`public/app.js` 是页面唯一的主逻辑文件（顶部通过 `import` 引用 `public/lib/app-utils.js`），可以按下面几组函数来读：

| 分组 | 代表函数 | 说明 |
|---|---|---|
| 状态初始化与持久化 | `initialize()`、`initializeState()`、`normalizeState()`、`buildHotBatchStore()`、`serializableState()`、`persistState()`、`persistLocalOnly()` | 从 `/api/bootstrap` 拿种子、合并 localStorage / 服务端状态 |
| 渲染 | `renderAll()`、`renderFeed()`、`renderPost()`、`renderComment()`、`renderHotBoard()`、`renderHotDetail()`、`renderSourceCard()`、`renderInspected()`、`renderTrace()`、`renderMemory()`、`renderStats()`、`renderRecognitionQueue()` | 纯「状态 → DOM」，不做网络请求 |
| 巡游与 Agent 调用 | `snapshotForAgent()`、`requestAgentAction()`、`validateAction()`、`applyAgentAction()`、`runStep()`、`startAutoRun()` | 快照打包、调用、动作落库、5 个流程步骤高亮 |
| 发帖/评论 | `submitPost()`、`submitPostComment()`、`submitReply()`、`pendingUserContent()` | 用户内容标记 `source: "manual"`，进入待识别队列 |
| 热搜 | `refreshHotSearches()`、`swapHotSearches()`、`syncPostHotRanks()`、`selectHot()`、`applyHotFilter()`、`openHotDetail()` / `closeHotDetail()`、`relatedHotPosts()` | 实时模拟刷新、换批、筛选、聚合弹层 |
| 路由 | `setRoute()`、`applyRoute()`、`parseRoute()`、`setView()`、`selectTopic()`、`clearFeedFilters()` | 深链与浏览器前进/后退 |
| 搜索 | `renderSuggestions()`、`moveSuggestion()`、`chooseSuggestion()` | 热搜 / 话题 / 讨论三类建议与键盘操作 |
| 多端同步 | `fetchSharedState()`、`loadSharedState()`、`scheduleSharedPush()`、`pushSharedState()`、`receiveSharedPayload()`、`adoptSharedState()`、`syncPoll()`、`connectSharedStream()`、`flushSharedState()`、`clearSharedState()`、`updateSyncBadge()` | SSE 为主、轮询兜底、beacon 收尾 |
| 杂项 | `showToast()`、`announce()`、`renderMentionedText()`、`voteIcon()` 等 | 提示、无障碍播报、@ 高亮 |

`public/lib/app-utils.js` 是**无 DOM 依赖的纯函数**，因此可以在 Node 里直接单测（见 `test/app-utils.test.mjs`）：

- `parseRouteHash()` / `routeDescriptor()` / `routeHashFor()`：深链解析与生成；
- `sortHotSearches()` / `cycleHotBatch()` / `batchLabel()`：热搜排序与批次轮换；
- `buildSuggestions()`：搜索建议（热搜 / 话题 / 讨论，去重截断）。

`public/index.html` 的结构分区（从外到内）：

1. 顶部栏：品牌与「演示社区」标识、搜索框与建议列表、提醒 / 主题 / 演示记录 / 用户入口；
2. 三栏主体：左侧导航（推荐、热搜榜、提到我、还没逛过、看山足迹、围观最多、今日话题）、中间信息流（热搜榜、发布区、待识别队列、筛选条、帖子列表）、右侧「刘看山 Agent 控制台」（巡游统计、候选顺序、内容来源、本次巡游、判断记录、最近经历、接口契约）；
3. 弹层：Agent 接口契约、热搜聚合弹层、演示记录导出/导入；
4. 全局提示：toast 区、无障碍播报区、移动端视图切换。

> **近期体验增强（以当前代码为准）**：暗色主题、提醒面板、路演模式浮层、演示记录导出/导入、多批热搜等属于**展示层增强**，由 `public/index.html`、`public/app.js`、`public/styles.css` 实现，不改变 2.4/2.5 的 Agent 契约。页面迭代较快时，请以这三个文件的当前实现为准，本文不展开具体按钮与文案。

### 2.4 平台服务（server.mjs）

一条请求进来先过安全头与可选的令牌/限流，再进入路由分发。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | `{ ok, mode, stateRev, adapter }`；`mode` 只是 `AGENT_MODE` 的展示值 |
| GET | `/api/bootstrap` | `{ ok, mode, adapter, seed, memory }`；`seed` 是 `cloneSeedState()` 的深拷贝 |
| POST | `/api/agent/act` | 请求体 `{ snapshot, options }`，必须 `Content-Type: application/json`（否则 415）；返回适配层结果 |
| GET | `/api/state` | `{ ok, rev, state }`；`state: null` 表示还没写入 |
| PUT | `/api/state` | 请求体 `{ state }`，`state` 必须是对象且含 `posts` / `history` 数组（否则 400）；成功 `rev + 1` |
| DELETE | `/api/state` | 清空共享状态并 `rev + 1`（页面「重置演示」会调用） |
| GET | `/api/state/stream` | SSE：连上立即推当前 `{rev, state}`，之后每次写入广播；15 秒心跳 |
| POST | `/api/state/beacon` | `sendBeacon` 兜底，允许 `application/json` 或 `text/plain`，body 与 PUT 相同 |
| GET / HEAD | 其余路径 | 从 `public/` 读静态文件，带路径穿越防护（`sanitizePath()`），404 / 500 统一 JSON |

关键实现函数：

- `updateSharedState()`：写状态 → `rev + 1` → 按需持久化 → 广播 SSE，被 PUT / DELETE / beacon 共用；
- `persistSharedState()` / `restoreSharedState()`：`DEMO_PERSIST=1` 时的原子写（临时文件 + rename）与启动恢复；
- `stateEventFrame()` / `broadcastSharedState()` / `writeSseFrame()` / `startSseHeartbeat()`：SSE 事件格式、在线客户端集合、心跳与清理；
- `applySecurityHeaders()` / `isTokenAuthorized()` / `checkRateLimit()`：安全头、可选令牌、可选限流；
- `readJson()`：2 MB 请求体上限；`sendJson()`：统一 JSON 响应（`Cache-Control: no-store`）；
- `sanitizePath()`：`..` 与 NUL 字符直接拒绝。

### 2.5 Agent 适配层（server/agent-adapter.mjs）

唯一对外入口是 `act(snapshot, options)`，内部按环境变量选择三条实现之一：

| 模式 | 触发条件 | 实现 | `meta.adapter` |
|---|---|---|---|
| 本地确定性演示 | 未设置 `AGENT_PYTHON` 与 `AGENT_WEBHOOK_URL` | `demoAct()` | `deterministic-demo` |
| 本地 Python 桥接 | 设置 `AGENT_PYTHON` | `pythonAct()` → `server/python-agent.py` | `local-python` |
| 外部 HTTP Agent | 设置 `AGENT_WEBHOOK_URL`（优先于 Python） | `webhookAct()` | `http-webhook` |

关键函数与职责：

| 函数 | 作用 |
|---|---|
| `demoAct()` | 确定性演示：取候选前 3 条浏览（`inspected`），第一条可执行的作为动作；遇到 `skip` 标记或重复文本则跳过；非跳过动作按帖子情绪附加表情，严肃讨论可不加 |
| `collectCandidates()` | 从快照收集 manual / mention / reply / hot / feed 候选，按 `candidateOrder` 排序 |
| `hotInfoFor()` / `hotSearchesOf()` | 用 `post.hotRank` 或 `hotSearches[].postIds` 反查帖子是否在热榜 |
| `sourceFor()` / `inferSourceForAction()` | 生成 / 反推 `meta.source`；外部 Agent 没给 `source` 时按快照与动作推断 |
| `rationaleFor()` / `buildCommentText()` / `buildReplyText()` | 生成演示 rationale 与文案（优先使用数据里的 `agentHint` / `signal`） |
| `validateAgentAction()` | 外部 Agent 动作必须包含 `action` / `post_id` / `reply_to_id` / `text`，动作必须是 `comment` / `reply` / `skip` |
| `getPostsForSnapshot()` / `getHistorySnapshot()` / `getHotSearchesSnapshot()` | 生成/裁剪快照字段的辅助导出，便于接入方复用（`server.mjs` 本身只用到 `act` 与 `adapterInfo`） |
| `adapterInfo` | 契约元信息：`{ name, contractVersion: "liu-agent-v1", actionFields, inputFields, description }` |

外部 Agent 的 `meta` 会做两件补充：动作正文末尾的表情标记会被解析成 `meta.sticker` 并从正文移除；没有 `meta.source` 时自动反推来源。支持「好奇」「开心」「灵感」「开心到飞起」「好耶」「冲鸭」「喜欢你」「哼」「不」「无语」「我不开心」。

### 2.6 演示数据（server/demo-data.mjs）

`seedState` 是唯一的种子数据源，`cloneSeedState()` 用 `structuredClone` 返回深拷贝，避免运行期修改污染种子。包含：

- `history`：初始已发生的 Agent 动作（演示「刘看山参与过 p2」的背景）；
- `topics`：`{ id, label, desc }`，左侧「今日话题」和帖子话题标签都从它取；
- `hotSearches` 以及后续批次（`hotSearchesAlt`、`hotSearchesC`、`hotSearchesD` 等）：每批热搜 `{ id, rank, title, topicId, heat, tag, summary, postIds }`；帖子通过 `topicId` 与热搜连接，热搜通过 `postIds` 反向索引讨论；
- `posts`：帖子及其 `comments`；帖子上的 `topicId` / `hotRank` / `hotId*` / `signal` / `agentHint` 是演示扩展字段。

> 批次数量与命名属于易变实现，具体以 `seedState` 当前字段与页面上「第 N 批」标签为准。

### 2.7 Python Agent（agent_demo.py + server/python-agent.py）

`agent_demo.py` 是单文件实现，同时支持 CLI 与 `import run_once`：

- `SYSTEM_PROMPT` / `STYLE_EXAMPLES`：刘看山人设与 5 个场景的 few-shot 风格样例；
- `validate_snapshot()`：带 JSON 路径的严格校验（含 ID 类型一致性、热搜结构、history 只允许 comment/reply）；
- `run_once(snapshot, generate, *, ...)`：主入口，负责候选排序、上下文拼装、模型调用、去重、预算与安全模式，返回四字段动作；
- `parse_model_text()`：解析模型输出（容错代码块、前后说明、尾逗号），空 `text` 表示主动 skip，超长/非法 JSON 抛 `ValueError`；
- 上下文包含 `recent_self`（近期自己说过的话）、`style_examples`、回复链路 `thread`、三渠道来源信息与 `hot_searches`；
- 去重：字符 bigram Jaccard，默认阈值 `0.72`；
- 上下文预算：`max_context_chars`（最低 200）、`max_context_tokens`（最低 100）；
- 候选顺序：`replies-first` / `comments-first` / `interleave` / `balanced`；
- 安全模式：`safety_mode="sensitive"` 时命中自伤/重病/法律等关键词直接 skip；
- 录制/回放：`create_recording_generator()` / `create_replay_generator()`，`--record-redact` 脱敏后不可回放。

CLI 模式（`python agent_demo.py --help` 可见全部参数）：

| 参数 | 用途 |
|---|---|
| （无参数） | 本地 mock 模型的三轮演示（评论 → 回复 → 跳过） |
| `--self-test` | 内置离线自测 |
| `--check` | 真实模型连通性与 JSON 输出检查（需要 Key） |
| `--validate <file>` / `--input <file>` | 校验快照 / 基于快照生成一条动作 |
| `--live` | 使用真实模型 |
| `--sample comment|reply|skip` | 导出示例快照 |
| `--record` / `--replay` / `--record-redact` | 录制、回放、脱敏 |
| `--candidate-order`、`--candidate-offset`、`--context-items`、`--max-context-chars`、`--max-context-tokens`、`--dedupe-threshold`、`--safety-mode` | 调候选顺序、续跑、上下文规模、去重与安全 |

`server/python-agent.py` 只做一件事：从 stdin 读 `{ snapshot, options }`，调用 `run_once()`（`create_live_generator(raise_on_failure=True)`），把动作 JSON 打到 stdout；出错把信息写到 stderr 并以非 0 退出，由 Node 侧转成网页错误提示。

### 2.8 测试与评测脚本

| 文件 | 类型 | 说明 |
|---|---|---|
| `test/agent-adapter.test.mjs` | Node 单元 | 动作契约、三渠道候选、确定性巡游、旧快照兼容、外部 webhook |
| `test/server.test.mjs` | Node 集成 | 页面/health/bootstrap/act、共享状态、SSE、beacon、持久化、令牌、限流、安全头 |
| `test/app-utils.test.mjs` | Node 单元 | 前端纯函数：深链解析/生成、热搜排序与批次、搜索建议 |
| `test/python-bridge.test.mjs` | Node 集成 | 用桩脚本覆盖 Python 桥接成功 / stderr 失败路径（无 Python 自动 SKIP） |
| `test/fixtures.test.mjs` | Node 契约 | 用 `fixtures/` 的请求/响应示例回归四字段契约与来源字段 |
| `scripts/check.mjs` | 编排 | 一键离线验收，见第 8 章 |
| `scripts/e2e-browser.mjs` + `scripts/e2e/` | 浏览器 e2e | 无头 Edge/Chrome + CDP，按功能拆分检查模块 |
| `verify_demo.py` | Python CLI 回归 | 对 `agent_demo.py` 做端到端命令行验证 |
| `eval_channels.py` | Python 离线冒烟 | 三渠道候选顺序与 context 结构检查（`--check`） |
| `eval_quality.py` / `eval_style.py` | Python 评测 | 质量/风格基线结构检查（`--check`）或真实模型评测（`--live`） |

`fixtures/` 中的 JSON 示例是契约的「可执行说明书」，例如 `fixtures/agent-request-hot-mention.json`（热搜 + @我 快照）、`fixtures/agent-response-reply.json` 等。

### 2.9 前端体验增强（说明边界）

以下功能属于演示体验层，**不属于 Agent 契约**，实现都在 `public/` 内：

- **暗色主题**：`public/styles.css` 的 `:root[data-theme="dark"]` 变量与 `public/app.js` 的主题切换逻辑；偏好保存在浏览器本地。
- **提醒 / 通知面板**：顶栏铃铛，展示待识别内容等提醒；纯前端汇总。
- **路演模式**：按内置脚本逐步执行演示动作（重置、筛热搜、刷新、换批、巡游等）并高亮目标区域，帮助现场按固定节奏演示；它只驱动页面已有的交互，不改变 Agent 契约。
- **演示记录导出 / 导入**：把当前帖子、热搜、巡游和记忆导出为 JSON；只含本地演示内容，不含任何 Key。
- **多批热搜**：`换一批` 在多个批次间轮换，批次与帖子的 `hotRank` 保持同步。

这些入口的名称和位置仍可能迭代，**以页面实际按钮和 `public/` 当前代码为准**。

---

## 3. 数据模型

### 3.1 数据从哪里来

| 数据 | 真源 | 运行期可变 |
|---|---|---|
| 帖子 / 评论 / 话题 / 热搜种子 | `server/demo-data.mjs` 的 `seedState` | 是（浏览器状态会改） |
| 初始 memory | `server.mjs` 的 `/api/bootstrap` 返回 | 是（浏览器追加） |
| 当前演示进度 | 浏览器 `state`（localStorage） + 服务端共享状态 | 是 |
| `history` | 浏览器在 Agent 动作执行成功后追加 | 是 |
| Agent 侧会话/记忆 | 快照里的 `history`/memory 由网页提供 | 网页负责 |

### 3.2 帖子 post

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 种子用 `p1`…；用户发帖用 `user-post-*` |
| `title` / `body` | string | 标题 / 正文 |
| `author` / `authorBadge` | string | 展示用作者信息 |
| `createdAt` | string | 展示用相对时间 |
| `votes` / `commentsCount` | number | 展示用互动数 |
| `tags` | string[] | 普通标签 |
| `topicId` | string \| null | 关联话题；热搜与话题筛选靠它 |
| `hotId` / `hotIdAlt` / `hotIdC` / `hotIdD` … | string | 各批次热搜里对应条目的 ID（批次机制扩展） |
| `hotRank` | number \| null | 当前批次的热榜排名；每次刷新/换批后由前端同步 |
| `coverTone` | string | 卡片封面配色（展示用） |
| `comments` | comment[] | 评论列表 |
| `source` | `"manual"` \| undefined | 用户新内容标记 |
| `mentionsAgent` | boolean | 帖子本身 @ 了刘看山 |
| `agentHint` / `signal` | string | 仅供演示适配器生成文案/rationale，通用 Agent 可忽略 |

### 3.3 评论 comment

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 帖子内唯一 |
| `text` | string | 正文；`@刘看山` 会被高亮 |
| `parent_id` | string \| null | 回复的父评论；顶层评论为 `null` |
| `author` | string | `刘看山` 表示 Agent 发言 |
| `isAgent` | boolean | Agent 发的评论 |
| `createdAt` / `likes` | string / number | 展示用 |
| `source` | `"manual"` | 用户评论标记 |
| `mentionsAgent` | boolean | 评论 @ 了刘看山 |
| `agentHint` | string | 演示适配器用来生成回复 |
| `sticker` | `好奇` \| `开心` \| `灵感` \| `开心到飞起` \| `好耶` \| `冲鸭` \| `喜欢你` \| `哼` \| `不` \| `无语` \| `我不开心` | Agent 表情包（从 `meta.sticker` 写入） |

### 3.4 热搜 hotSearch

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 如 `hot-wood` |
| `rank` | number | 榜单名次，决定筛选顺序与候选 hotRank 排序 |
| `title` | string | 热搜标题 |
| `topicId` | string | 关联话题 |
| `heat` | number | 热度（纯前端随机模拟增长，不是真实数据） |
| `tag` | `沸` \| `热` \| `新` \| `升` | 榜单标签 |
| `summary` | string | 一句话摘要，用于聚合弹层与 tooltip |
| `postIds` | string[] | 关联讨论；与同 `topicId` 的帖子一起决定「聚合」内容 |

浏览器状态里当前批次放在 `state.hotSearches`，全部批次存放在 `state.hotBatchStore`（`{ A: [...], B: [...], ... }`），当前批次标记为 `state.hotBatch`。

### 3.5 话题 topic

`{ id, label, desc }`。帖子的 `topicId`、热搜的 `topicId`、左侧「今日话题」和聚合弹层共用同一套话题；`desc` 是话题简介。快照可选携带 `topics: [{ id, label }]`，Agent 不传话题表时适配层会回退到演示数据的话题表。

### 3.6 历史 history

Agent 成功执行的动作才写入 `history`（`skip` 不写）：

```json
{
  "action": "comment",
  "post_id": "p1",
  "reply_to_id": null,
  "comment_id": "liu-...",
  "text": "刘看山已经发出的内容"
}
```

`history` 同时是 Agent 判断「已处理过什么」的依据：适配层用 `reply_to_id` 和 `comment_id` 去重，Python 侧也按同样的信息避免重复。

### 3.7 浏览器状态 state（`serializableState()`）

| 字段 | 说明 |
|---|---|
| `posts` / `history` | 主数据，也是共享状态的最小校验字段 |
| `hotSearches` / `hotBatchStore` / `hotBatch` | 当前批次热搜、全批次存储、当前批次字母 |
| `topics` | 话题表 |
| `memory` | 最近经历（Agent 每次动作后 unshift，最多保留一定条数） |
| `rounds` / `skipCount` | 巡游轮数 / 跳过数 |
| `traces` | 判断记录（含来源 channel、tone、时间；只保留最近若干条） |
| `lastAction` / `lastSource` / `lastInspected` / `lastCandidateId` | 最近一轮动作、来源、浏览过的候选、选中候选 |
| `hotUpdatedAt` | 最近一次热搜刷新/换批的时间戳，用于「更新于 HH:MM」 |

localStorage 键：`liu-kanshan-community-demo-v2`；主题偏好与令牌另有独立键。服务端**只校验** `posts` 与 `history` 是数组，其余字段原样存取。

### 3.8 快照 snapshot（网页 → Agent）

`snapshotForAgent()` 只挑 Agent 需要的字段：

```json
{
  "posts": [{
    "id": "p1",
    "title": "帖子标题",
    "body": "正文",
    "source": null,
    "agentHint": null,
    "signal": "判断说明",
    "topicId": "t-handwork",
    "hotRank": 1,
    "mentionsAgent": false,
    "comments": [{
      "id": "p1-c1",
      "text": "评论正文",
      "parent_id": null,
      "source": null,
      "agentHint": null,
      "mentionsAgent": false
    }]
  }],
  "history": [{ "action": "comment", "post_id": "p2", "reply_to_id": null, "comment_id": "liu-p2-1", "text": "..." }],
  "hotSearches": [{ "id": "hot-wood", "rank": 1, "title": "…", "topicId": "t-handwork", "heat": 486000, "tag": "沸", "summary": "…", "postIds": ["p1"] }],
  "topics": [{ "id": "t-handwork", "label": "下班后做点别的" }]
}
```

**兼容性不变式**：`hotSearches`、`topicId`、`hotRank`、`mentionsAgent`、`topics` 都是可选扩展字段；忽略它们时，旧的 `posts + history` 契约仍然成立（全部帖子按推荐流处理）。

### 3.9 共享状态（服务端）

服务端保存的是网页 `serializableState()` 的整份对象（`{ rev, state }`），只做最小结构校验。它同时供多标签页同步和 `DEMO_PERSIST=1` 的跨重启恢复使用；它**不是** Agent 契约的一部分，但会直接影响下次快照内容。

---

## 4. 三渠道内容与候选优先级

### 4.1 三个来源

| 渠道 | `channel` | 页面呈现 | 判定方式 |
|---|---|---|---|
| @我的 | `mention` | 左侧「提到我」、评论 `@ 刘看山` 高亮与标记 | 评论或帖子 `mentionsAgent: true`，或正文含 `@刘看山`（Agent 自己的发言不算） |
| 热搜 | `hot` | 社区热搜榜、热搜筛选、聚合弹层 | 帖子对应 `hotSearches[].postIds`，或 `post.hotRank` 能匹配到热榜条目 |
| 刷到的 | `feed` | 推荐信息流 | 其余帖子 |
| 用户新内容 | `manual` | 发帖区、待识别队列 | `source: "manual"` 且尚未被 Agent 处理 |

### 4.2 候选收集规则（`collectCandidates()`）

1. 遍历所有帖子；按 `history` 计算「已回复的评论」「已评论过的帖子」「已处理过的评论」；
2. 评论如果 `source: "manual"` 且未处理 → **manual reply 候选**（最高优先）；
3. 评论 @ 了刘看山且未处理 → **mention reply 候选**（刘看山自己发的评论排除）；
4. 用户回复了刘看山（`parent_id` 指向已知的 Agent 评论）→ **reply 候选**，channel 归到帖子所属来源（hot / feed）；
5. 帖子级别：用户新帖未处理 → **manual comment 候选**；帖子被 @ → **mention comment 候选**；其余按是否热榜分成 **hot comment** / **feed comment** 候选；已评论过的帖子不再产生 comment 候选；
6. 热榜评论候选按 `hotRank` 升序排序。

### 4.3 四种候选顺序（`options.candidateOrder`）

| 取值 | 顺序 | 说明 |
|---|---|---|
| `replies-first`（默认） | manual → mention → 其他 reply → hot（按 hotRank） → feed | 页面默认 |
| `comments-first` | manual → hot → feed → mention → 其他 reply | 先看评论型候选 |
| `interleave` | manual → reply 组与 comment 组交替 | 回复/评论交错处理 |
| `balanced` | manual → 其余按「历史活跃度低」优先，活跃度相同按 mention/reply/hot/feed | 避免热帖一直占满候选 |

### 4.4 种子上的确定性巡游

在初始种子数据上，默认顺序会得到一段确定性序列（这也是 e2e 和演示脚本依赖的路径）：

```text
reply p3-c3（@我的）
→ reply p7-c3（@我的）
→ reply p2-c3（用户回复刘看山）
→ comment p1（热搜 #1）
→ skip p4（热搜 #2）
```

注意：热搜每 25 秒模拟刷新可能改变排名，从而使「热搜」那几步的顺序变化；页面以当时的榜单为准。演示前点「重置演示」可回到稳定初始状态。

### 4.5 `meta.source`

适配层在 `meta.source` 中返回本轮来源：

```json
{
  "channel": "hot",
  "label": "热搜榜",
  "hotRank": 1,
  "hotId": "hot-wood",
  "topicId": "t-handwork",
  "topicLabel": "下班后做点别的"
}
```

`channel` 取值 `manual` / `mention` / `hot` / `feed`。内容不在热榜上时 `hotRank` / `hotId` / `topicId` / `topicLabel` 为 `null`。网页用它点亮右侧「内容来源」卡片、判断记录来源标签和状态文案。

### 4.6 Python 侧对齐

`agent_demo.py` 的候选逻辑与 Node 适配层同构：mention 优先、hot 按 `hotRank` 排序、`hotSearches` 轻量校验、context 里带 `source` / `mention` / `hot_searches`，`--candidate-order` 语义一致。离线冒烟脚本 `eval_channels.py --check` 会验证这些行为。

---

## 5. 快照与 Action 契约

### 5.1 调用时序

```text
页面状态 state
  └─ snapshotForAgent() 打包 posts/history/hotSearches/topics
       └─ POST /api/agent/act { snapshot, options }
            └─ server/agent-adapter.mjs :: act(snapshot, options)
                 ├─ demoAct()（默认）
                 ├─ pythonAct()（AGENT_PYTHON）
                 └─ webhookAct()（AGENT_WEBHOOK_URL）
            └─ 返回 { action, meta }（meta 为展示扩展，不属于核心契约）
  └─ validateAction() → applyAgentAction()
       ├─ comment / reply：写评论、写 history、写 memory、展开并高亮帖子
       └─ skip：skipCount + 1、写 memory 与判断记录，不写 history
       └─ persistState() → localStorage + 共享状态同步
```

### 5.2 请求

```http
POST /api/agent/act
Content-Type: application/json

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

### 5.3 响应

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
    "candidateId": "p1:post",
    "rationale": "从热搜榜 #1「下班后学木工为什么让人上头」进入讨论。",
    "source": { "channel": "hot", "label": "热搜榜", "hotRank": 1 },
    "inspected": [],
    "latencyMs": 3
  }
}
```

### 5.4 动作约束（四字段契约）

| 字段 | 类型 | 约束 |
|---|---|---|
| `action` | string | `comment` / `reply` / `skip` |
| `post_id` | string \| number \| null | `skip` 时为 `null`；同一快照内 ID 类型必须一致（网页统一用字符串） |
| `reply_to_id` | string \| number \| null | `reply` 时为被回复评论 ID；其余为 `null` |
| `text` | string | `skip` 时为空字符串；其他动作不超过 200 字 |

`meta` 不属于核心契约，只用于展示；外部 Agent 不返回 `meta` 也不影响动作执行。正文末尾的表情标记是可选扩展（见 2.5）。

### 5.5 options 可选字段

| 字段 | 默认 | 说明 |
|---|---|---|
| `candidateOrder` | `replies-first` | 四种候选顺序之一 |
| `candidateOffset` | `0` | 演示适配器的候选起点（用于续跑/浏览下一批） |
| `maxContextChars` | 不限 | 用户上下文最大字符数（最低 200，Python 侧生效） |
| `maxContextTokens` | 不限 | 用户上下文估算 token 上限（最低 100，Python 侧生效） |
| `dedupeThreshold` | `0.72` | 近似去重阈值；`1` 只拦截规范化后完全相同的正文 |
| `safetyMode` | `off` | `sensitive` 时命中敏感词直接 skip（Python 侧） |

### 5.6 错误、超时与重试

- `/api/agent/act` 的 `Content-Type` 不是 JSON → 415；
- 快照缺 `posts` / `history` 数组 → 适配层抛 `TypeError`，服务端返回 500 JSON error；
- 外部 Agent 401 / 429 / 超时 / 无效 JSON → 适配层抛错，网页显示错误条与「重试」按钮，且**不写入任何动作**；
- 网页侧请求超时 70 秒；适配层默认超时：Python 桥接 65 秒、webhook 20 秒，可用 `AGENT_TIMEOUT_MS` 覆盖；
- 失败不会污染 `state` / `history`。

---

## 6. 前端关键流程与实现位置

### 6.1 启动流程（`initialize()`）

```text
fetch /api/bootstrap
  → initializeState()：优先 localStorage，否则用 seed + bootstrap.memory
  → loadSharedState()：GET /api/state
       ├─ 服务端有状态 → 采纳服务端状态（覆盖本地）
       ├─ 服务端为空且本地有进度 → 把本地进度 PUT 上去
       └─ 都为空 → 用种子
  → bindEvents()
  → applyRoute()（按 location.hash 恢复视图）
  → connectSharedStream()（SSE）
  → 定时器：每 25 秒模拟热搜刷新（页面可见且不忙时）、每 10 秒轮询同步兜底
```

### 6.2 巡游 / 单步 / 自动巡游

- `runStep()`：5 个流程阶段（读取记忆 → 浏览讨论 → 形成判断 → 参与互动 → 写入经历），其间调用一次 Agent；失败时 `ui.stage` 复位并展示错误；
- `startAutoRun()`：循环 `runStep()`，**遇到第一次 skip 或达到单轮上限就停**，按钮文案在「开始自主巡游 / 停止巡游」间切换；
- `applyAgentAction()`：`rounds + 1`；`comment`/`reply` 生成 `liu-...` 评论 ID、写入 `comments` / `history` / `memory`、展开并高亮帖子；`skip` 只增 `skipCount` 并写 memory / 判断记录；
- 右侧「内容来源」卡片显示三个来源的抓取数量、本轮浏览的 3 条候选与选中项；「判断记录」带来源标签；「最近经历」展示 memory 前几条。

### 6.3 用户发帖 / 评论 / 待识别队列

- `submitPost()`：标题 + 正文（可带 `#话题` 标签），新帖 `source: "manual"` 且置顶高亮；正文含 `@刘看山` 会标记 `mentionsAgent`；
- `submitPostComment()` / `submitReply()`：以「我」的身份写评论或回复，同样带 `source: "manual"` 与 `mentionsAgent` 检测；
- `pendingUserContent()`：用户新帖 / 新评论在未被 Agent 处理前进入待识别队列，页面显示「有 N 条评论/帖子等待刘看山识别」并提供「让刘看山看看」；
- 下一次巡游时，这些内容会成为 **manual 候选**（最高优先级），因此演示可以现场「发一条 → 立刻让 Agent 看到」。

### 6.4 热搜实时刷新与换一批

- `refreshHotSearches({ manual })`：每 25 秒自动调用一次（页面可见且不忙）；热度随机上涨，偶尔相邻排名互换，随后重排 `rank`、`syncPostHotRanks()`、更新 `hotUpdatedAt` 与「更新于 HH:MM」；手点刷新按钮会加动画和 toast；
- `swapHotSearches()`：在多个热搜批次之间轮换，提示当前批次，清空筛选并同步 `post.hotRank`；
- 两者都会写回状态并触发同步/持久化，因此其他窗口和 Agent 快照看到的排名一致。

### 6.5 筛选、聚合弹层与话题

- `selectHot()` / `applyHotFilter()`：点热搜或帖子上的「热搜 #N」标签进入热搜筛选；筛选逻辑是「`postIds` 命中 或 `post.topicId` 与热搜 `topicId` 相同」，所以一条热搜可能带出多篇讨论；
- `renderFilterBar()` / `renderFeedTitle()`：筛选条、聚合按钮、标题与热度；
- `openHotDetail()` / `renderHotDetail()` / `closeHotDetail()`：聚合弹层（`<dialog>`），展示热度、话题、关联讨论；支持「只看相关讨论」、逐篇展开、Esc/遮罩关闭与焦点恢复；
- `selectTopic()`：点帖子话题标签或左侧「今日话题」进入话题筛选，与热搜筛选共用筛选条。

### 6.6 深链路由

支持（以 `public/lib/app-utils.js` 的 `routeDescriptor()` 与 `app.js` 的 `applyRoute()` 为准）：

```text
#/                        推荐流
#/hot                     热搜讨论视图
#/hot/:hotId              只看某条热搜带出的讨论
#/topic/:topicId          只看某个话题
#/post/:postId            展开并高亮某篇帖子
#/mentions                提到我
#/unseen                 还没逛过
#/visited                看山足迹
#/liked                  围观最多
```

`setRoute()` 用 `history.pushState` 写 hash；`popstate` / `hashchange` 触发 `applyRoute()`。刷新页面、直接分享链接、前进/后退都能恢复视图。

### 6.7 搜索建议

`buildSuggestions()` 在输入时给出热搜 / 话题 / 讨论三类建议（去重、截断）；`moveSuggestion()` 支持 ↑↓，Enter 选中，Esc 关闭；选中热搜/话题直接进入对应筛选，选中讨论进入 `#/post/:id`。`Ctrl/Cmd + K` 聚焦搜索框。

### 6.8 多端同步（前端侧）

- 状态变化 → `persistState()` → `scheduleSharedPush()`：700ms 防抖后 `PUT /api/state`；
- 同步以 SSE 为主：`connectSharedStream()` 监听 `state` 事件；`receiveSharedPayload()` 在 `rev` 与本地相同则忽略，`ui.busy`（巡游中）时先暂存，等当前步骤结束后再采纳，避免打断演示；
- `syncPoll()` 每 10 秒 GET 兜底；服务端不可用时徽章隐藏、退回 localStorage 单机模式；
- `flushSharedState()`：`pagehide` / 页面隐藏时若还有未推送的改动，用 `navigator.sendBeacon()`（失败退回 `fetch keepalive`）兜底；
- `clearSharedState()`：重置时 `DELETE /api/state`，其他窗口收到 `state: null` 后恢复初始数据。

### 6.9 可访问性

- `announce()` 写入 `#a11yAnnouncer`（`aria-live`），把巡游/同步结果播报给读屏；
- 热搜刷新/折叠按钮维护 `aria-expanded`，搜索框维护 combobox 的 `aria-expanded`，弹层使用原生 `<dialog>` 并做焦点恢复，Esc 可关闭；
- `prefers-reduced-motion` 下关闭动画与平滑滚动。

### 6.10 响应式

`public/styles.css` 的断点（数值以当前文件为准）：

| 断点 | 变化 |
|---|---|
| `max-width: 1120px` | 左侧导航隐藏，顶部出现「推荐 / 热搜榜 / 提到我」视图切换；热搜榜在窄屏折叠 |
| `max-width: 820px` | 单栏布局、顶部栏精简、右侧控制台移到内容下方 |
| `max-width: 480px` | 进一步隐藏次要信息（热搜热度、来源说明等） |
| `prefers-reduced-motion: reduce` | 关闭动画/过渡/平滑滚动 |

---

## 7. 多端同步与持久化（服务端契约）

### 7.1 API 一览

| 方法 | 路径 | 请求 | 成功响应 |
|---|---|---|---|
| GET | `/api/state` | — | `{ ok: true, rev, state }` |
| PUT | `/api/state` | `{ state }`（`posts`/`history` 必须是数组） | `{ ok: true, rev }` |
| DELETE | `/api/state` | — | `{ ok: true, rev, state: null }` |
| GET | `/api/state/stream` | — | SSE 流：`event: state` + `{rev, state}` |
| POST | `/api/state/beacon` | `{ state }`（json 或 text/plain） | `{ ok: true, rev }` |

错误：非法 state → 400 `{ error: "state 必须包含 posts 和 history 数组" }`；错误 Content-Type → 415；错误方法 → 405。

### 7.2 rev 语义

- `rev` 是单调递增整数，每次成功写入（PUT / DELETE / beacon）`+1`；
- 客户端只在 `rev` 变化时采纳远端状态，避免回环；自己推上去后记住服务端返回的 `rev`；
- 多端是**最后写入者胜**，没有合并、没有冲突提示。

### 7.3 SSE 协议

```text
GET /api/state/stream
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-store
Connection: keep-alive

连接建立后立即发送：
event: state
data: {"rev":0,"state":null}

之后每次写入广播同样的 event: state；每 15 秒发送 ": ping\n\n" 心跳。
```

限制：单进程内存广播，不跨 Node 实例；重连只拿最新快照，没有 Last-Event-ID 断线重放；慢客户端未做背压。

### 7.4 beacon

页面隐藏/关闭时用 `navigator.sendBeacon("/api/state/beacon", Blob)` 发送未推送的状态，body 与 PUT 相同。服务端接受 `application/json` 或 `text/plain`，校验通过后同样 `rev + 1` 并广播。

### 7.5 DEMO_PERSIST 持久化

`DEMO_PERSIST=1 npm start` 时：

- 每次写入把 `{ rev, state }` 写到项目内的 `server/demo-state.json`；
- 采用「临时文件 + rename」原子写，写失败保留旧文件并只打日志，不阻塞演示；
- DELETE 时删除状态文件；启动时若文件存在则恢复 `rev` 与 `state`，坏 JSON 从空状态开始；
- 仅用于本地演示：单进程写、无锁、不跨实例。

### 7.6 什么时候会用到同步

- 同一服务、多个标签页/窗口：SSE 实时同步，徽章短暂显示「刚同步」；
- 刷新页面：优先恢复共享状态（比 localStorage 新），再退回 localStorage；
- 演示前点「重置演示」：`DELETE /api/state` + 清 localStorage，所有窗口一起回到初始数据。

---

## 8. 测试体系

### 8.1 分层

```text
              ┌─────────────────────────────┐
              │ npm run check（一键离线验收） │
              └──────────────┬──────────────┘
     ┌───────────────────────┼─────────────────────────┐
     ▼                       ▼                         ▼
Node 测试              Python（可选）              浏览器 e2e（可 SKIP）
node --test            self-test / CLI / eval        CDP + 无头 Edge/Chrome
契约、适配层、HTTP       三渠道冒烟、质量/风格结构      核心交互、深链、同步、视觉回归
```

### 8.2 Node 测试（`npm test` → `node --test`）

| 文件 | 覆盖 |
|---|---|
| `test/agent-adapter.test.mjs` | 三渠道候选、mention 优先、确定性巡游、旧快照兼容、manual 优先、四种候选顺序、快照透传、skip 形状、参数校验、外部 webhook |
| `test/server.test.mjs` | 页面与基础 API、共享状态 GET/PUT/DELETE 与 rev、非法 state、SSE、beacon、`DEMO_PERSIST` 原子写与恢复、`DEMO_TOKEN`、`DEMO_RATE_LIMIT`、安全响应头 |
| `test/app-utils.test.mjs` | 前端纯函数：深链解析/生成、热搜排序与批次、搜索建议 |
| `test/python-bridge.test.mjs` | Python 桥接成功/失败（用 `test/fixtures/stub-*.py` 桩，无 Python 自动 SKIP） |
| `test/fixtures.test.mjs` | `fixtures/` 契约示例回归 |

### 8.3 Python 侧

```bash
python agent_demo.py --self-test      # 内置离线自测
python eval_channels.py --check       # 三渠道离线冒烟（不需要 Key）
python verify_demo.py                 # CLI 端到端回归
python eval_quality.py --check        # 质量基线结构检查（离线）
python eval_style.py --check          # 风格基线结构检查（离线）

# 需要 OPENAI_API_KEY 的真实模型评测（交付环境未包含 Key）
python agent_demo.py --check
python eval_quality.py --live
python eval_style.py --live --out style_results.jsonl
```

> 这些脚本的具体检查项数会随迭代变化，**以实际输出为准**，不要在文档/汇报里引用固定数字。

### 8.4 浏览器 e2e（`npm run test:e2e`）

- 入口 `scripts/e2e-browser.mjs` 自己找浏览器（`E2E_BROWSER` 优先，其次 Windows 默认 Edge/Chrome 路径与 PATH），自己用空闲端口启动 `server.mjs`，用 Node 原生 WebSocket + CDP 驱动无头浏览器（Node ≥ 22 才有全局 WebSocket），结束后清理进程与临时目录；
- `scripts/e2e/harness.mjs` 提供浏览器/服务端启停、CDP 客户端、页面求值、轮询断言、PNG 解码与像素比较；
- 检查模块：
  - `checks-core.mjs`：首页加载、热搜实时刷新、聚合弹层、话题筛选、提到我、搜索建议、自主巡游、移动端布局、页面无 JS 异常；
  - `checks-routes.mjs`：深链 `#/hot/:id`、`#/topic/:id`、`#/post/:id` 的刷新/后退，以及「换一批」；
  - `checks-sync.mjs`：共享状态 API、SSE、beacon、页面同步采纳、移动端同步徽章；
  - `checks-visual.mjs`：截取 `#hotBoard` 与 `.source-card` 与 `scripts/e2e-baselines/*.png` 做像素回归（差异像素占比低于阈值视为通过；首次运行自动生成基线）；
- **SKIP 规则**：找不到浏览器 / Node 没有全局 WebSocket → 打印 SKIP 并以退出码 2 结束，`npm run check` 视为「跳过而非失败」；`E2E_VISUAL=0` 可单独关闭视觉回归。

### 8.5 `npm run check` 做了什么（`scripts/check.mjs`）

1. 解析 Python：`AGENT_PYTHON` → `PYTHON` → `python3` → PATH 的 `python` → Windows 注册表；找不到就打印跳过提示；
2. 清洗环境：设置 `PYTHONIOENCODING=utf-8`、删除 `OPENAI_API_KEY`（避免确定性测试被真实 Key 污染）；
3. 依次运行：Node 测试 → Python 自测 → 三渠道冒烟 → CLI 回归 → 质量基线结构 → 风格基线结构（Python 不可用时整组跳过）；
4. 最后运行浏览器 e2e：退出码 0 通过、2 SKIP、其他失败；
5. 全程任何一步非 0（SKIP 除外）都会让 `npm run check` 失败。

**当前环境下的真实数量与通过情况，以 `npm run check` 的实际输出为准。**

---

## 9. 部署与安全

### 9.1 运行要求与启动

- Node.js **20+**，零第三方依赖，不需要 `npm install`；
- 默认端口 `4173`，可用 `PORT` 覆盖；
- Windows：双击 `start-demo.cmd`（脚本会依次尝试 PATH、`%ProgramFiles%\nodejs`、以及本机运行时缓存路径，找不到会提示安装）；
- 只适合本地/内网演示，不建议直接暴露到公网。

### 9.2 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `PORT` | `4173` | HTTP 端口 |
| `AGENT_MODE` | `demo` | 只作为 `/api/health`、`/api/bootstrap` 的展示字段，不切换实现 |
| `AGENT_PYTHON` | 未设置 | 设置后走本地 Python 桥接（`server/python-agent.py`） |
| `AGENT_WEBHOOK_URL` | 未设置 | 设置后走外部 HTTP Agent；**优先于** `AGENT_PYTHON` |
| `AGENT_TIMEOUT_MS` | Python 65000 / webhook 20000 | 适配层调用超时 |
| `AGENT_BRIDGE` | `server/python-agent.py` | 测试钩子：替换 Python 桥接脚本路径（主要给 `test/` 用） |
| `AGENT_SAFETY_MODE` | `off` | `server/python-agent.py` 的默认安全模式（`sensitive` 可选） |
| `DEMO_PERSIST` | 关闭 | `=1` 时把共享状态持久化到 `server/demo-state.json` |
| `DEMO_TOKEN` | 空 | 非空时启用演示令牌（见 9.3） |
| `DEMO_RATE_LIMIT` | 空 | 形如 `20/10`，启用固定窗口限流（见 9.3） |
| `OPENAI_API_KEY` / `OPENAI_MODEL` / `OPENAI_TIMEOUT_SECONDS` / `OPENAI_MAX_RETRIES` / `OPENAI_MAX_OUTPUT_TOKENS` | — | 仅 Python 真实模型模式使用 |
| `E2E_BROWSER` / `E2E_VISUAL` | 自动探测 / 开启 | 仅浏览器 e2e 使用；`E2E_VISUAL=0` 跳过视觉回归 |

### 9.3 可选安全开关（默认全关，路演不需要开）

**`DEMO_TOKEN`（可选演示令牌）**——设置非空值后启用：

- 需要令牌的接口：`/api/state`（含 GET/PUT/DELETE）、`/api/state/stream`、`/api/state/beacon`、`/api/agent/act`；
- 传递方式：请求头 `X-Demo-Token`，或 query 参数 `token`（SSE 用 query）；缺失/错误返回 401 `{ error: "需要有效的演示令牌" }`；
- `/api/health`、`/api/bootstrap` 和静态页面**免令牌**；
- 前端已支持令牌：用 `http://localhost:4173/?token=xxx` 打开一次，页面会把令牌记在浏览器本地并自动附加到后续请求；不想启用时**不要设置**该变量；
- 设计用途：把演示 API 临时暴露给内网/外部联调时的最低门槛，不是账号体系。

**`DEMO_RATE_LIMIT`（可选限流）**——格式 `次数/秒`，例如 `20/10` 表示 10 秒内最多 20 次：

- 对 `/api/state*` 与 `/api/agent/act` 按客户端 IP 计数；超限返回 429 `{ error: "请求过于频繁", retryAfter }` 并带 `Retry-After` 头；
- 默认关闭；开启时请给足额度，避免页面同步/轮询被 429 打断。

**安全响应头**——所有响应（静态文件、API、404、SSE）统一附加：

```text
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Cross-Origin-Opener-Policy: same-origin
Content-Security-Policy: default-src 'self'; img-src 'self' data:; script-src 'self';
                        style-src 'self' 'unsafe-inline'; connect-src 'self';
                        base-uri 'none'; form-action 'self'
```

### 9.4 数据与免责

- **不接入真实知乎**：页面固定显示「演示社区」「虚拟互动环境」，热搜、热度、排名都是本地模拟，不抓取真实网络数据；不要把它包装成真实社区活动。
- 演示数据全部来自 `server/demo-data.mjs`，用户现场发的内容只在本机/本服务内存与浏览器 localStorage 中。
- 导出/导入的演示记录只包含本地演示内容，不含任何 Key。
- 真实模型 API Key 只能从服务端环境变量读取，**不要写进源码、JSON、Markdown 或提交包**。

### 9.5 部署注意事项

- `/api/state` 默认无鉴权、只做最小结构校验，本地演示没问题；不要把服务直接暴露公网。
- `DEMO_PERSIST=1` 会在 `server/demo-state.json` 留下演示状态；交付/打包前删掉它。
- 服务是单进程的：共享状态、SSE、限流计数、持久化都在进程内存/单文件里，多实例不共享。
- 没有账号、用户鉴权、多人协作，也不做后台管理。

---

## 10. 已知限制（排障时会用到的真相）

1. 默认适配器返回的是**确定性演示文案**，不代表真实模型质量；真实质量需要 Key 跑 `eval_quality.py --live` / `eval_style.py --live`。
2. 热搜热度增长与排名互换由前端随机模拟，每 25 秒刷新一次；「实时」只是演示效果。
3. 去重是字符 bigram 近似匹配，不是语义去重；阈值过低会误杀，建议保持 `0.72`。
4. `safetyMode=sensitive` 是关键词规则，不是内容审核系统；默认关闭。
5. 多端同步是「最后写入者胜」，仅限同一 Node 服务；SSE 不跨实例、无断线重放、无背压。
6. `DEMO_PERSIST=1` 是单进程文件写、无锁。
7. 浏览器 e2e 需要 Node ≥ 22 与本机 Edge/Chrome；视觉回归基线与本机字体/浏览器版本相关，换机器可能需要重新生成基线。
8. 前端展示层迭代较快（暗色主题、提醒、路演模式、导出/导入、多批热搜等），细节以 `public/` 当前代码为准；`README.md` / `HANDOFF.md` 里较早的按钮/批次描述可能滞后。

---

## 11. 扩展与维护指南

### 11.1 换一个 Agent

- **只想改逻辑**：改 `server/agent-adapter.mjs` 的 `act()` 或 `demoAct()`，保持返回 `{ action, meta }` 形状即可；
- **接 Python**：设置 `AGENT_PYTHON`，让 `server/python-agent.py`（或自己的桥接脚本）从 stdin 读 `{ snapshot, options }`、往 stdout 写动作 JSON；
- **接 HTTP**：设置 `AGENT_WEBHOOK_URL`，服务会 POST `{ snapshot, options }` 并读取响应；
- **接真实模型**：优先在 Python 侧扩展 `agent_demo.py`（候选、prompt、去重、预算、安全都已就位），网页与 Node 不需要改。

### 11.2 改演示数据

- 改 `server/demo-data.mjs` 的 `seedState`（帖子、评论、话题、热搜、初始 history）；
- 若新增热搜批次，记得同步 `public/app.js` 的批次存储与 `post.hotId*` 映射，以及 `/api/bootstrap` 透传（`seed` 是整份种子深拷贝，一般会自动带出）；
- 修改后跑 `npm test`，再跑 `npm run check`；e2e 的首屏断言会直接暴露数据形状变化。

### 11.3 加前端功能

- 只改展示/交互、不改变快照与动作的：放在 `public/`，纯函数尽量放到 `public/lib/` 并补 Node 单测（参考 `test/app-utils.test.mjs`）；
- 改了快照字段的：必须同步更新 `snapshotForAgent()`、`server/agent-adapter.mjs`、`agent_demo.py` 的契约与 `fixtures/`、`AGENT_HANDOFF.md`；
- 改了共享状态字段的：只需保证 `posts` / `history` 仍存在（服务端最小校验），但多端之间的字段要能互相兼容。

### 11.4 更新文档的约定

- **不写死测试数量、检查项数量和通过数**：统一写「以 `npm run check` 实际输出为准」；
- **不写死易变的 UI 位置/文案**：写「以页面实际按钮为准」，或在文档里指向 `public/` 当前代码；
- 架构变更只改本文对应章节；演示步骤变更改 `docs/DEMO_PLAYBOOK.md`；使用说明变更改 `README.md`；交接变动改 `HANDOFF.md` / `AGENT_HANDOFF.md`。

---

## 12. 附录

### 12.1 命令速查

```bash
npm start                     # 启动演示（默认 4173）
npm test                      # Node 测试
npm run test:e2e              # 浏览器 e2e（可能 SKIP）
npm run check                 # 一键离线验收
node --check server.mjs       # 语法检查
node --check public/app.js
node --check server/agent-adapter.mjs
python agent_demo.py --self-test
python verify_demo.py
python eval_channels.py --check
python eval_quality.py --check
python eval_style.py --check
```

### 12.2 关键文件索引

| 想了解 | 先看 |
|---|---|
| 怎么启动 / 怎么验收 | `README.md`、`HANDOFF.md` 第 2 节 |
| 页面数据怎么变 | `public/app.js`（`snapshotForAgent` / `applyAgentAction`） |
| 候选怎么排 | `server/agent-adapter.mjs`（`collectCandidates`） |
| 动作契约细节 | `HANDOFF.md` 第 3、6 节；`fixtures/`；`AGENT_HANDOFF.md` |
| Python Agent | `agent_demo.py` 顶部注释与 `run_once()` |
| 状态同步协议 | `server.mjs` 的 `/api/state*` 路由与 `docs/ARCHITECTURE.md` 第 7 章 |
| 现场怎么演示 | `docs/DEMO_PLAYBOOK.md` |
| 测试怎么跑 | `scripts/check.mjs`、`scripts/e2e-browser.mjs` |

### 12.3 预览图

（均在 `docs/` 目录下）

- 桌面端：`preview-desktop.jpg`
- 热搜榜：`preview-hot-board.png`
- 热搜聚合弹层：`preview-hot-detail.png`
- 移动端：`preview-mobile.jpg`
- 发布区（移动端）：`preview-composer-mobile.png`

> 预览图是某一时刻的截图；页面迭代后请以实际运行效果为准。
