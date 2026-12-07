# 更新日志

## 1.6.2 - 2026-12-07

- Python Agent 增加 OpenAI-compatible Chat Completions 模式。
- 支持通过 `OPENAI_BASE_URL`、`OPENAI_API_MODE=chat` 接入 DeepSeek。
- 线上增加独立 Python 虚拟环境与运行时环境启动脚本。
- `/api/health` 已验证切换为 `adapter.name=local-python`、`mode=python`。

## 1.6.1 - 2026-12-06

- 新增 8 张刘看山情绪表情包：开心到飞起、我不开心、哼、喜欢你、好耶、不、冲鸭、无语。
- 表情标签、Agent 适配层与页面渲染贯通；确定性巡游按讨论情绪选用表情。
- 调整刘看山语气：更外放、爱找乐子，可自然使用“哈哈”；不把反问当成交互任务。
- 重写演示回复与 few-shot，减少固定热梗、自报狐设和心理咨询式表达。

## 1.6.0 — 2026-12-04（第四轮）

- 顶栏「提醒」中心：@ 刘看山与用户新内容汇总、未读徽章、点击跳转。
- 「路演模式」10 步脚本化演示，自动高亮当前区域，可上一步/下一步/退出。
- 演示记录导出 / 导入 JSON，导入后同步到多端。
- 深色主题切换并记住偏好；主要组件、热搜榜、弹层、通知均适配。
- 热搜扩到四批（A/B/C/D）循环切换，新增帖子 `hotIdAlt/C/D` 与 `hotSearchesAlt/C/D`。
- 前端纯函数抽到 `public/lib/app-utils.js` 并补 Node 单测（路由 / 搜索建议 / 排序 / 批次）。
- 服务端可选 `DEMO_TOKEN`、`DEMO_RATE_LIMIT` 与安全响应头（默认关闭，不影响演示）。
- 新增 `docs/ARCHITECTURE.md`、`docs/DEMO_PLAYBOOK.md`、演示 GIF、深色/路演模式预览图。
- 测试：Node 测试增加前端纯函数与服务端令牌/限流/安全头用例；Python 三渠道冒烟保持。

## 1.5.0 — 2026-12-04（第三轮）

- 深链路由：`#/hot/:id`、`#/topic/:id`、`#/post/:id`、`#/hot`、`#/mentions`、`#/unseen`、`#/visited`、`#/liked`；刷新保留视图，前进/后退可用。
- 热搜「换一批」：新增第二批 8 条热搜，与同一批帖子和话题相连；换批后同步更新帖子 `hotRank`。
- 多端同步升级：新增 SSE `GET /api/state/stream`（首帧 + 变更广播 + 15 秒心跳）与 `POST /api/state/beacon`；前端 SSE 为主、10 秒轮询兜底，页面隐藏/关闭时 `sendBeacon` 兜底；同步徽章短暂显示「刚同步」。
- 移动端同步徽章改为 8px 绿点。
- `DEMO_PERSIST=1` 状态文件改为临时文件 + rename 原子写。
- 测试：Node 测试 25 项（新增 SSE / beacon / 原子持久化）；新增 `eval_channels.py` 三渠道离线冒烟 7 项；浏览器 e2e 拆分并按功能新增深链、换一批、SSE、beacon、同步采纳、移动端圆点断言与 PNG 视觉回归。
- 交付：长预览图改为 JPEG，新增 CHANGELOG。

## 1.4.0 — 2026-12-04（第二轮）

- 热搜实时模拟（25 秒自动刷新 + 手动刷新 + 更新时间 + 动画）。
- 热搜聚合弹层，支持多篇关联讨论与「只看相关讨论」。
- 移动端热搜折叠（前 5 条 + 展开全部）与「推荐 / 热搜榜 / 提到我」视图切换。
- 搜索建议（热搜 / 话题 / 讨论，键盘操作）。
- 共享演示状态 `/api/state`（GET / PUT / DELETE）+ 多标签页同步 + `DEMO_PERSIST=1` 文件持久化。
- 可访问性：`aria-live` 播报、`aria-expanded`、弹层焦点管理、搜索 combobox 属性。
- 浏览器端到端测试入库并接入 `npm run check`。

## 1.3.0 — 2026-12-04（第一轮）

- 新增「社区热搜榜」板块：8 条热搜（沸/热/新/升）、话题连接、点击筛选。
- Agent 三渠道内容源：刷到的、热搜、@我的；候选优先级 `manual → mention → hot → feed`，`meta.source` 返回来源。
- 新增 10 篇讨论、10 个话题、2 条 @ 刘看山 评论；右侧「内容来源」卡片与判断来源标签；本轮浏览候选面板。
- Python Agent 支持 `hotSearches` / mention / 来源 context；`agent_demo.py --self-test` 44 项、`verify_demo.py` 62 项。
- 文档与桌面/移动端预览图同步。

## 1.2.0 — 2026-12-01

- 语料版人设：短括号动作、90–120 字轻松讨论、争议站中间、情感先接情绪。
- 全量加固：近似去重、字符/token 预算、balanced 候选、safety 模式、录制脱敏、质量/风格基线、Node/Python 回归与一键检查。
