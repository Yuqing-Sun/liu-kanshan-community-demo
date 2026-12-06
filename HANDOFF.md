# 刘看山社区演示平台交接说明

交接日期：2026-12-04（热搜 + 三渠道 + 实时热搜/聚合弹层/深链/SSE 多端同步/路演模式/深色主题；原 2026-12-01 版记录保留在文末）

## 1. 交付范围

这是一个可在本地运行、外观接近知乎的演示社区，不连接真实知乎。它负责提供帖子、评论、热搜榜、话题、用户发帖、用户评论、巡游状态、判断记录和最近经历；Agent 负责对网页提交的快照返回一条评论、回复或跳过动作。

2026-12-04 起，平台模拟三个内容来源：**刷到的**（推荐流）、**热搜**（热榜话题及关联讨论）、**@我的**（评论里点名刘看山的帖子）。热搜话题通过 `topicId` / `postIds` 与讨论帖连接，左侧可切换“热搜榜 / 提到我”视图，右侧「内容来源」卡片展示三个来源的抓取数量；Agent 候选按 `manual → mention → hot → feed` 的优先级（@我的优先于热搜，热搜优先于推荐流）选择互动对象。

同一天的后续迭代补齐了演示体验：热搜实时刷新、热搜聚合弹层、移动端视图切换与榜单折叠、搜索建议、深链路由、四批热搜「换一批」、SSE 多端共享状态（`/api/state/stream`，关闭页面用 `sendBeacon` 兜底，可选文件持久化）、提醒中心、10 步路演模式、演示记录导出/导入、深色主题、可选令牌/限流/安全头，以及浏览器端到端测试（含视觉回归与可访问性检查）。
现场演示请直接看 [docs/DEMO_PLAYBOOK.md](docs/DEMO_PLAYBOOK.md)，架构说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

当前包含一个确定性的本地演示适配器，用于在真实 Agent 接入前完整演示前端链路。真实模型、长期记忆策略和内容审核应由 Agent 开发同学继续接入。

## 2. 快速验收

环境要求：Node.js 20 或更高。

```bash
npm test
npm start
# 可选：设置 AGENT_PYTHON 后做完整离线验收
npm run check
```

打开 <http://localhost:4173>。项目没有第三方运行依赖。`npm run check` 会串起 Node 测试、Python 自测、62 项 CLI 回归、20 条质量基线和 50 条风格基线结构检查；Python 不可用时只影响这一条检查，不影响默认演示。

建议按以下路径验收：

1. 首页可见「社区热搜榜」8 条热搜；点第 1 条「下班后学木工为什么让人上头」，确认只显示关联讨论 p1，并出现「热搜 #1」筛选条。
2. 点筛选条里的「查看热搜聚合 →」，确认弹层展示热度、话题和关联讨论；点「关闭」后点「查看全部」恢复。
3. 点热榜第 4 条「城市里不起眼的治愈角落」再点聚合，确认弹层里有多篇关联讨论（p2、p5）。
4. 点榜单右上角刷新按钮，确认热度和「更新于 HH:MM」变化；搜索框输入“木工”，确认出现热搜建议，点第一条进入热搜筛选。
5. 点帖子上的 `# 一个人的旅行` 话题标签或左侧「今日话题」，确认切换为话题筛选；点「查看全部」恢复。
6. 点左侧「提到我」，确认只显示 p3、p7，并自动展开两条 `@刘看山` 评论（高亮 + 「@ 刘看山」标记）。
7. 点击“开始自主巡游”，确认出现 5 步判断：@我的两条 → 回复 → 热搜评论 → 热搜跳过；右侧「内容来源」卡片依次点亮来源，判断记录带 @我 / 热搜标签，并展示本轮浏览的 3 条候选。
8. 在页面顶部以“我”的身份发布一篇帖子，确认出现“待刘看山识别”。
9. 点击“让刘看山看看”，确认新帖子下出现 AI 评论。
10. 展开任意帖子，以“我”的身份发表评论（可在正文写 `@刘看山`），确认该评论进入待识别队列；再次点击“让刘看山看看”，确认 AI 回复挂在该用户评论下面。
11. 刷新页面，确认本轮内容与巡游记录仍保留；深链验收：打开 `#/hot/hot-wood` 刷新后仍是热搜讨论，`#/topic/t-travel` 刷新后仍是 p3，浏览器后退回到上一视图。
12. 点榜单「换一批」，确认变成「第 2 批」且首条热搜变化；再点一次回到第 1 批。
13. 再开一个同地址窗口，确认 2 秒内同步到同一进度（顶部短暂显示「刚同步」）；切到其他标签页再回来，最后一步操作不丢（`sendBeacon` 兜底）。
14. 点击“重置演示”，确认恢复到初始数据，另一个窗口也同步重置。
15. 窄屏验收：把窗口缩到 1120px 以下（或手机尺寸），确认顶部出现「推荐 / 热搜榜 / 提到我」切换；热搜榜默认 5 条并可「展开全部」；同步徽章为绿色小圆点；点「提到我」仍能展开两条 @ 评论。
16. 点顶栏「提醒」：确认 2 条 @ 提醒，点第一条跳到「提到我」；点主题按钮切换深色并刷新确认偏好保留。
17. 点「演示记录」：导出 JSON、再导入同一文件，确认轮次与讨论恢复；点「路演模式」按下一步走 2~3 步，确认高亮与进度。
18. 需要安全演示时：`DEMO_TOKEN=xxx npm start` 后用 `http://localhost:4173/?token=xxx` 打开；需要限流时加 `DEMO_RATE_LIMIT=20/10`。

## 3. Agent 接入位置

唯一需要对接的业务入口：

```text
POST /api/agent/act
```

网页发送：

```json
{
  "snapshot": {
    "posts": [],
    "history": [],
    "hotSearches": []
  },
  "options": {
    "candidateOrder": "replies-first",
    "maxContextChars": null,
    "maxContextTokens": null,
    "dedupeThreshold": 0.72,
    "safetyMode": "off"
  }
}
```

`candidateOrder` 支持 `replies-first`、`comments-first`、`interleave`、`balanced`。`balanced` 按历史活跃度优先处理冷门帖子/评论；`maxContextChars` 最低 200，`maxContextTokens` 最低 100；`dedupeThreshold` 取 0 到 1；`safetyMode` 取 `off` 或 `sensitive`。网页默认只传 `candidateOrder`，其余字段可由服务端或环境变量决定。

适配层返回：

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

`meta` 不属于 Agent 核心契约，`meta.source` 只用于页面展示来源（`manual` / `mention` / `hot` / `feed`）。`action` 必须严格包含：

| 字段 | 类型 | 约束 |
|---|---|---|
| `action` | 字符串 | `comment`、`reply` 或 `skip` |
| `post_id` | 字符串、整数或 `null` | `skip` 时为 `null` |
| `reply_to_id` | 字符串、整数或 `null` | `reply` 时为被回复评论的 ID |
| `text` | 字符串 | `skip` 时为空字符串，其他动作不超过 200 字 |

同一个 ID 类型必须在快照内保持一致。网页当前统一使用字符串 ID。

### 共享演示状态 API（页面内部使用）

网页会把当前演示进度同步到服务端，多标签页 / 多窗口通过它同步（不是 Agent 契约，但会影响快照内容）：

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/state` | 返回 `{ ok, rev, state }`；`state: null` 表示尚未写入 |
| `PUT` | `/api/state` | body `{ "state": {...} }`（需含 `posts`、`history` 数组），返回新 `rev`；rev 单调递增 |
| `DELETE` | `/api/state` | 清空共享状态并 rev+1；页面「重置演示」会调用 |
| `GET` | `/api/state/stream` | SSE：连上立即发 `{rev, state}`，之后每次写入广播；15 秒心跳；断开自动清理 |
| `POST` | `/api/state/beacon` | 页面隐藏/关闭时 `sendBeacon` 兜底，`application/json` / `text/plain` 均可，body 与 PUT 相同 |

- 默认纯内存，Node 重启后清空；设置 `DEMO_PERSIST=1` 时把 `{rev, state}` 原子写入 `server/demo-state.json`（临时文件 + rename），启动时恢复（演示用途，单进程写、无锁）。
- 前端以 SSE 为主、10 秒轮询兜底；顶部徽章显示「多端已同步 / 刚同步 / 同步中… / 仅本机」，窄屏为绿色小圆点。服务端不可用时自动退回 localStorage 单机模式。
- 页面隐藏/关闭时用 `sendBeacon` 写入未推送状态，避免丢最后一步操作；`rev` 相同的广播会被忽略，避免回环。
- 热搜实时刷新/换一批时，前端会同步更新 `post.hotRank` 并写入快照，因此 Agent 侧看到的排名与页面一致（快照字段契约不变）。
- 注意：`/api/state` 无鉴权、只做最小结构校验（`posts`/`history` 数组），仅适合本地演示。

## 4. 两种接入方式

### 方式 A：直接替换本地适配器

修改：

```text
server/agent-adapter.mjs
```

保留导出的 `act(snapshot, options)`，内部可以调用 Python、模型 SDK 或其他服务。网页与其他接口无需改动。

### 方式 B：外部 HTTP Agent

让 Agent 服务接收 `{ snapshot, options }` 并返回上述动作对象，然后启动网页：

```bash
AGENT_WEBHOOK_URL=http://127.0.0.1:8000/run npm start
```

超时默认 20 秒，可通过 `AGENT_TIMEOUT_MS` 设置。

外部服务响应可以是：

```json
{
  "action": {
    "action": "reply",
    "post_id": "p1",
    "reply_to_id": "user-comment-1",
    "text": "回复正文"
  },
  "meta": {
    "rationale": "用户刚刚补充了一个可继续讨论的细节。"
  }
}
```

## 5. 与 `agent_demo.py` 对齐

建议 Python 侧提供一个薄 HTTP 包装：

```python
result = run_once(
    body["snapshot"],
    generate,
    candidate_order=body.get("options", {}).get(
        "candidateOrder", "replies-first"
    ),
)
return {"action": result}
```

本包 `agent_demo.py` 已支持：

```json
{
  "source": "manual"
}
```

该字段可以出现在 `post` 或 `comment` 上。Python 候选规则会优先处理带 `source: "manual"` 的新帖子或新评论；手动顶层评论即使 `parent_id` 为 `null`，也会正确回退到帖子级父评论，不会再触发 KeyError。

`source` 是扩展字段，不影响原始 `posts + history` 主契约。

## 6. 快照字段

### 帖子

核心字段：

```json
{
  "id": "p1",
  "title": "帖子标题",
  "body": "帖子正文",
  "comments": []
}
```

网页额外传给适配器的字段（`topicId` / `hotRank` / `signal` 是 2026-12-04 新增，都可选）：

```json
{
  "source": "manual",
  "agentHint": null,
  "signal": "帖子适合参与的判断说明，供演示适配器生成 rationale",
  "topicId": "t-handwork",
  "hotRank": 1,
  "mentionsAgent": false
}
```

### 评论

```json
{
  "id": "c1",
  "text": "评论正文",
  "parent_id": null,
  "source": "manual",
  "agentHint": null,
  "mentionsAgent": false
}
```

`mentionsAgent: true` 表示这条评论 @ 了刘看山（正文通常含 `@刘看山`）；Agent 会把它当作 mention 候选优先回应。

### 热搜

```json
{
  "id": "hot-wood",
  "rank": 1,
  "title": "下班后学木工为什么让人上头",
  "topicId": "t-handwork",
  "heat": 486000,
  "tag": "沸",
  "summary": "一句话热搜摘要",
  "postIds": ["p1"]
}
```

`hotSearches` 是可选顶层数组；缺失 / 空数组时适配层把全部帖子当推荐流处理。网页还会可选传 `topics: [{id, label}]`，用于把 `topicId` 解析成话题名。

### 历史

```json
{
  "action": "comment",
  "post_id": "p1",
  "reply_to_id": null,
  "comment_id": "liu-1",
  "text": "刘看山已经发出的内容"
}
```

`skip` 不写入 `history`。网页会在独立判断记录和记忆面板中展示跳过行为。

## 7. 页面状态与职责边界

- 网页负责生成 `snapshot`、执行 Agent 返回的动作、更新帖子/评论、写入本地 `history` 和展示记忆。
- 网页负责把三个内容来源打包进快照：推荐流顺序的 `posts`、`hotSearches` 热搜榜、`mentionsAgent` @标记；并展示 `meta.source` 来源。
- Agent 不直接操作 DOM。
- 演示进度优先同步到服务端内存（`/api/state`），多标签页/多窗口通过 SSE 实时同步（10 秒轮询兜底）；页面隐藏/关闭时 `sendBeacon` 兜底。服务端不可用时退回浏览器 `localStorage` 单机模式。没有账号系统、用户鉴权或多人协作。
- 视图支持深链（`#/hot/:id`、`#/topic/:id`、`#/post/:id` 等），刷新和前进/后退都恢复视图。
- 热搜热度/排名是前端模拟变化，刷新后会同步更新帖子的 `hotRank` 再进入快照。
- 页面明确标注“演示社区”和“虚拟互动环境”，不得把这些内容当作知乎真实用户活动。
- 如接入真实模型，API Key 只能从服务端环境变量读取，不要写入源码、JSON 或提交包。

## 8. 代码地图

```text
public/index.html              页面结构（热搜榜、聚合弹层、搜索建议、同步徽章、提醒、路演面板、演示记录弹窗）
public/styles.css              响应式视觉与组件样式（含深色主题）
public/app.js                  发帖、评论、巡游、热搜实时刷新/换批、深链、聚合弹层、搜索建议、SSE 多端同步、提醒、路演模式、导出/导入
public/lib/app-utils.js        前端纯函数：路由解析、搜索建议、热搜排序、批次循环
public/assets/                 刘看山演示素材
server.mjs                     静态服务、JSON API、/api/state、SSE 推送、beacon、原子持久化、可选令牌/限流/安全头
server/agent-adapter.mjs       Agent 唯一适配入口（三渠道候选、meta.source、AGENT_BRIDGE 测试钩子）
server/python-agent.py         stdin/stdout Python 桥接
server/demo-data.mjs           初始帖子、四批热搜榜、话题、评论和历史
agent_demo.py                  Python Agent（含质量/预算/去重/安全/三渠道逻辑）
verify_demo.py                 62 项 CLI 回归
eval_channels.py               三渠道离线冒烟评测（--check，7 项检查）
eval_quality.py                20 条质量基线（--check / --live）
eval/quality_cases.json        质量基线数据
eval_style.py                  50 条风格基线（--check / --live / --score）
eval/style_cases.jsonl         风格语料数据
scripts/check.mjs              一键离线验收（Node/Python/浏览器 e2e）
scripts/e2e-browser.mjs        浏览器端到端测试入口（无浏览器时 SKIP）
scripts/e2e/                   按功能拆分的 e2e 检查模块与 CDP harness
scripts/e2e-baselines/         视觉回归基线截图
test/agent-adapter.test.mjs    动作契约和候选行为测试
test/app-utils.test.mjs        前端纯函数单测（路由 / 搜索建议 / 排序 / 批次）
test/server.test.mjs           HTTP 集成测试（/api/state、SSE、beacon、令牌、限流、安全头）
test/python-bridge.test.mjs    Python 桥接成功/失败回归
fixtures/                      可参考的请求和响应示例（含热搜 + @我 示例）
docs/ARCHITECTURE.md           架构与模块说明
docs/DEMO_PLAYBOOK.md          现场路演手册
docs/demo-tour.gif             演示动效
docs/                          桌面端/移动端/热搜榜/聚合弹层/深色/路演模式预览图
CHANGELOG.md                   版本更新日志
```

## 9. 已知限制

- 当前默认 Agent 内容是确定性演示文案，不代表最终模型质量；真实模型质量仍需用 Key 跑 `eval_quality.py --live` 与 `eval_style.py --live`。
- 现有去重是字符 bigram 近似匹配，不是语义模型去重；阈值过低会误杀合法重复，建议先保持 0.72。
- `safetyMode=sensitive` 是关键词规则，不是内容审核系统；默认关闭，开启前需确认误杀范围。
- 热搜榜和话题是本地演示数据，热度变化与排名互换由前端随机模拟，不做真实热榜抓取；“实时”只是演示效果。
- 没有账号系统、多人同时编辑和后台管理；多端同步仅限同一 Node 服务，最后写入者胜，`DEMO_PERSIST=1` 是单进程文件写、无锁。
- SSE 是单进程内存广播，不跨 Node 实例；重连只拿最新快照（无 Last-Event-ID 断线重放），慢客户端未做背压。
- 浏览器 e2e 需要 Node ≥ 22（原生 WebSocket）和本机 Edge/Chrome，缺失会 SKIP；视觉回归基线与本机字体/浏览器版本相关，换机器可能需要重新生成基线。
- `DEMO_TOKEN` 走明文 header/query，仅适合内网演示；`DEMO_RATE_LIMIT` 是单进程固定窗口；公网访问需自行加 HTTPS 与正式鉴权。
- 深色主题只覆盖主要组件；路演模式/导出导入是前端演示辅助，不改变 Agent 契约。
- 共享状态服务不可用时会自动退回 localStorage 单机模式；换浏览器或执行重置后会恢复初始数据。
- 外部 Agent 的 401、429、超时和无效 JSON 需要由外部服务妥善处理；网页会显示失败提示、保留重试按钮且不写入动作。
- 外部 Agent 未返回 `meta.source` 时，适配层会按快照和动作反推来源，保证页面三渠道标签仍可用。

## 10. 提交前检查

```bash
npm test                 # 当前 35 项 Node 测试（2 项 Python 桥接缺 Python 时 skip）
node --check public/app.js
node --check public/lib/app-utils.js
node --check server.mjs
node --check server/agent-adapter.mjs
npm run test:e2e         # 浏览器端到端 + 视觉回归 + 可访问性（无 Edge/Chrome 或 Node<22 时 SKIP）
npm run check            # 需要 AGENT_PYTHON 或 PATH 上的 python；自动串起 e2e
python eval_channels.py --check
python eval_quality.py --check
python eval_style.py --check
```

本项目当前实测结果（2026-12-04 第四轮，使用包内运行时；数量以 `npm run check` 实际输出为准）：

```text
Node 测试：35 项（33 pass + 2 个 Python 桥接在无 Python 环境 skip；有 Python 时 35/35）
Python self-test：44 项 OK
eval_channels.py --check：7/7 PASS
verify_demo.py：62 项 PASS，FAILURES: none
eval_quality.py --check：20/20
eval_style.py --check：50/50
浏览器 e2e：92 条断言全部 PASS（含深链、四批换一批、SSE、beacon、同步采纳、通知、深色主题、演示记录、路演模式、令牌、安全头、a11y 与视觉回归）
npm run check：exit 0
```

必须现场再验证以下链路：

```text
热搜：点热榜第 1 条 → 只显示 p1；「查看热搜聚合」→ 弹层可看关联讨论
热搜第 4 条「城市里不起眼的治愈角落」聚合 → 2 篇关联讨论（p2/p5）
实时：点刷新按钮 → 热度与「更新于 HH:MM」变化
换一批：点「换一批」→ 第 2 批且首条变化 → 再点回第 1 批
深链：#/topic/t-travel 刷新仍是 p3；#/hot/hot-wood 刷新仍是热搜讨论；后退正常
搜索：输入“木工” → 热搜建议；点击进入热搜筛选
话题：点 # 一个人的旅行 → 只显示 p3
@我：点「提到我」→ p3/p7 自动展开两条 @刘看山 评论
初始巡游：5 步 reply/mention → comment/hot → skip/hot
多端：两个窗口同地址 → 2 秒内 SSE 同步（徽章短暂「刚同步」）→ 隐藏页面最后一步不丢 → 重置两边同步
移动端：390px 宽 → 热搜默认 5 条可展开；视图切换可用；同步徽章为绿色圆点
用户发帖：新帖 → Agent 评论
用户评论：新评论（可带 @刘看山）→ Agent 回复
外部 Agent：设置 AGENT_WEBHOOK_URL 后动作与 meta.source 正常
```

以上检查全部通过后，本平台即可作为黑客松现场演示环境使用。

## 11. 2026-12-04 热搜与三渠道改造记录

- 数据：`server/demo-data.mjs` 扩充为 10 帖（p1–p8 在热榜，p9/p10 只在推荐流）、10 个话题、8 条热搜（沸/热/新/升）、2 条未回复的 @刘看山 评论（p3-c3、p7-c3）；帖子增加 `topicId` / `hotRank` / `signal`，评论增加 `mentionsAgent`。
- 前端：新增「社区热搜榜」板块（点击筛选 + 热搜标签反向筛选）、「热搜榜 / 提到我」导航、话题标签与筛选条、@ 高亮与「评论里 @ 刘看山」标记、右侧「内容来源」卡片（@我 / 热搜 / 刷到，含本轮浏览的 3 条候选与选中项）、判断记录来源标签；窄屏（≤1120px，左侧导航隐藏）新增「推荐 / 热搜榜 / 提到我」视图切换；用户输入 `@刘看山` 会自动标记为 mention；本地存储键升级为 `v2`。
- Node 适配层：`collectCandidates` 输出 manual / mention / hot / feed 四类候选，默认顺序 `manual → mention → 其他 reply → hot（hotRank 升序）→ feed`；`meta.source` 返回 `{channel, label, hotRank, hotId, topicId, topicLabel}`；`getPostsForSnapshot` 透传 `topicId` / `hotRank` / `mentionsAgent` / `signal`；新增 `getHotSearchesSnapshot`；外部 Agent 无 `meta.source` 时按快照反推。
- Python Agent：`hotSearches` 轻量校验（带路径 `ValueError`）、mention 优先、hotRank 排序、context 新增 `source` / `mention` / `hot_searches`、候选来源 info 日志；self-test 39 → 44，verify_demo 59 → 62。
- 测试：Node 13 → 20 项（含热搜 + @我 fixture、确定性 5 步、旧快照兼容、`meta.source`）；浏览器无头验收覆盖热搜筛选、话题筛选、提到我、5 步巡游，无 console 报错。
- 已同步文档：`README.md`、`HANDOFF.md`、`AGENT_HANDOFF.md`（含附录 A/B 重新生成）、`docs/` 预览图。

## 12. 2026-12-04 第二轮：实时热搜与演示体验补全

- 热搜实时化：前端每 25 秒模拟热度上涨、偶尔相邻排名互换；提供手动刷新按钮、更新时间与刷新动画；`prefers-reduced-motion` 下关闭动画。刷新后同步更新帖子的 `hotRank`。
- 热搜聚合弹层：筛选热搜后「查看热搜聚合 →」展示热度、话题、关联讨论（`postIds` + 同话题），支持「只看相关讨论」和逐篇展开；热搜与讨论支持多对多（hot-city 关联 p2/p5）。
- 移动端：热搜榜折叠前 5 条 + 「展开全部」；顶部「推荐 / 热搜榜 / 提到我」视图切换；聚合弹层在窄屏单列按钮。
- 搜索建议：热搜 / 话题 / 讨论三类建议，↑↓/Enter/Esc 键盘操作，选中后直接进入对应筛选。
- 多端同步：新增 `/api/state`（GET/PUT/DELETE，rev 单调递增）+ 前端 4 秒轮询，顶部同步徽章；`DEMO_PERSIST=1` 可选写 `server/demo-state.json` 跨重启恢复。
- 可访问性：`aria-live` 判断播报、刷新/折叠按钮 `aria-expanded`、聚合弹层焦点管理、搜索建议 combobox 属性。
- 测试：Node 20 → 22 项（新增共享状态 API 用例）；新增 `scripts/e2e-browser.mjs` 浏览器端到端测试并接入 `npm run check`（无浏览器 / Node<22 自动 SKIP）；`package.json` 增加 `test:e2e`。
- 文档与截图：README / HANDOFF / AGENT_HANDOFF 同步；`docs/` 更新桌面、移动、热搜榜、聚合弹层、发布区预览图。

## 13. 2026-12-04 第三轮：深链、SSE 与换一批

- 深链路由：`#/hot/:id`、`#/topic/:id`、`#/post/:id`、`#/hot`、`#/mentions`、`#/unseen`、`#/visited`、`#/liked`；刷新保留、前进/后退可用。
- 换一批：新增第二批 8 条热搜（`hotSearchesAlt` 与帖子 `hotIdAlt`），榜单右上角切换，两批共用同一批帖子/话题；换批后同步帖子 `hotRank`。
- 多端同步升级：服务端新增 SSE `GET /api/state/stream`（首帧 + 广播 + 15 秒心跳）与 `POST /api/state/beacon`；前端 SSE 为主、10 秒轮询兜底，`pagehide`/`visibilitychange` 时 `sendBeacon` 兜底；同步徽章短暂显示「刚同步」。
- 移动端同步徽章改为 8px 绿色圆点。
- 持久化加固：`DEMO_PERSIST=1` 状态文件改为临时文件 + rename 原子写，失败保留旧文件。
- 测试：Node 22 → 25 项（SSE / beacon / 原子持久化）；新增 `eval_channels.py` 三渠道离线冒烟 7 项；浏览器 e2e 拆分为入口 + harness + 按功能模块，新增深链、换一批、SSE、beacon、同步采纳、移动端圆点与 PNG 视觉回归（基线存 `scripts/e2e-baselines/`）。
- 交付：长预览图改为 JPEG，新增 `CHANGELOG.md`，版本 1.5.0。

## 14. 2026-12-04 第四轮：通知、路演、深色主题与安全配置

- 顶栏新增「提醒」中心（@ 刘看山与用户新内容，未读徽章，点击跳转）、深色主题切换（记住偏好）、演示记录导出/导入 JSON。
- 新增 10 步「路演模式」，自动高亮当前区域，支持上一步/下一步/退出。
- 热搜扩到四批（A/B/C/D）循环切换；新增 `hotIdAlt/C/D` 与 `hotSearchesAlt/C/D` 数据字段。
- 前端纯函数抽到 `public/lib/app-utils.js`（路由解析 / 搜索建议 / 热搜排序 / 批次循环），新增 `test/app-utils.test.mjs`。
- 服务端可选 `DEMO_TOKEN`（X-Demo-Token 或 ?token=）、`DEMO_RATE_LIMIT=次数/秒`、安全响应头（nosniff / DENY / no-referrer / COOP / CSP）；默认关闭不影响演示。
- 新增 `docs/ARCHITECTURE.md`、`docs/DEMO_PLAYBOOK.md`、`docs/demo-tour.gif`、深色/路演模式预览图。
- 测试：Node 35 项（含前端纯函数、SSE/beacon/原子持久化、令牌/限流/安全头）；浏览器 e2e 新增通知/主题/演示记录/路演模式/导入/令牌/安全头/a11y 检查（以 `npm run check` 实际输出为准）。
- 交付：预览图 JPEG 压缩 + 演示 GIF，版本 1.6.0。

## 15. 2026-12-01 加固记录

- `agent_demo.py`：新增近似去重（`DUPLICATE_SIMILARITY=0.72`，bigram Jaccard）、字符/token 双预算、`balanced` 候选、`safety` 关键词跳过、live 环境变量（`OPENAI_TIMEOUT_SECONDS`、`OPENAI_MAX_RETRIES`、`OPENAI_MAX_OUTPUT_TOKENS`）与延迟/token 日志。
- `python-agent.py`：把 `maxContextChars`、`maxContextTokens`、`dedupeThreshold`、`safetyMode` 传给 `run_once`；`AGENT_SAFETY_MODE` 可设默认值。
- `agent-adapter.mjs`：新增 `AGENT_BRIDGE` 测试钩子；`balanced` 候选；stderr 失败信息保留。
- 前端：失败条 + 重试、70 秒请求超时、耗时 trace、Esc 关闭契约弹窗、焦点恢复、`balanced` 选项、`aria-busy`。
- 测试：Node 13 项（含 Python 桥接成功/失败，缺 Python 自动 skip）；Python self-test 39 项；`verify_demo.py` 59 项；`eval_quality.py --check` 20/20；`eval_style.py --check` 50/50。
- 人设 2026-12-01 语料版：`SYSTEM_PROMPT` 加入短括号动作、90–120 字、争议站中间、情感先接情绪四条规则；`STYLE_EXAMPLES` 5 条按场景注入上下文。工作区保留改动前备份 `agent_demo_persona-v1_before-corpus.py`。
- 风格基线：`eval/style_cases.jsonl` 50 条、`eval_style.py --check/--live/--score`；参考正文平均 4.76/5。
- 真实模型验收：`python agent_demo.py --check`、`python eval_quality.py --live`、`python eval_style.py --live --out style_results.jsonl`；需要 `OPENAI_API_KEY` 与已安装 `openai` 的 Python 环境，当前交付环境未包含 Key。
