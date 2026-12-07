/**
 * 刘看山 Agent 适配层。
 *
 * 平台只依赖 `act(snapshot, options)`：
 * - 输入 snapshot 保持 `posts + history` 主契约，可选携带 `hotSearches`（热搜榜）。
 *   posts 可携带 `topicId` / `hotRank`，comments 可携带 `mentionsAgent`；
 *   忽略这些扩展字段时，旧契约仍然成立（全部按推荐流处理）。
 * - 输出 action 严格保持 `action / post_id / reply_to_id / text` 四个字段。
 * - meta.source 标注本次判断来自哪个内容来源：
 *   manual（用户新内容）/ mention（@我的）/ hot（热搜榜）/ feed（刷到的）。
 *
 * 候选优先级（默认 replies-first）：
 *   manual → mention → 其他 reply（用户回复刘看山）→ hot 评论 → feed 评论。
 *
 * 接入真实 Agent 时，可以保留此文件的导出函数，在内部把 snapshot
 * 转发给 Python 服务或 HTTP 服务，不需要修改网页。
 */

import { execFile } from "node:child_process";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { seedState } from "./demo-data.mjs";

const DUPLICATE_MIN_LENGTH = 8;
const STICKER_TAGS = [
  "好奇",
  "灵感",
  "开心",
  "开心到飞起",
  "好耶",
  "冲鸭",
  "喜欢你",
  "哼",
  "不",
  "无语",
  "我不开心"
];
const STICKER_PATTERN = new RegExp(
  `^([\\s\\S]*\\S)\\s*\\[表情:(${STICKER_TAGS.join("|")})\\]\\s*$`,
  "u"
);
const DEMO_STICKERS = new Map([
  ["p1", "开心到飞起"],
  ["p2", "喜欢你"],
  ["p3", "冲鸭"],
  ["p5", "好耶"],
  ["p6", "无语"],
  ["p8", "哼"],
  ["p9", "喜欢你"],
  ["p10", "无语"]
]);

const CHANNEL_LABELS = {
  manual: "用户新内容",
  mention: "@我的内容",
  hot: "热搜榜",
  feed: "刷到的"
};

// balanced 排序在历史活跃度相同时的优先级：mention/回复优先，其次热搜讨论，最后推荐流。
const BUCKET_PRIORITY = {
  manual: 0,
  mention: 1,
  reply: 2,
  hot: 3,
  feed: 4
};

// 快照契约只要求 hotSearches、不带话题表；演示数据的话题标签作为兜底查找表，
// 前端若把 topics 一并放进 snapshot，会优先使用快照里的标签。
const DEMO_TOPIC_LABELS = new Map(
  (seedState.topics ?? []).map((topic) => [String(topic.id), topic.label])
);

function pythonAct(snapshot, options) {
  const bridge = process.env.AGENT_BRIDGE
    ? (isAbsolute(process.env.AGENT_BRIDGE)
      ? process.env.AGENT_BRIDGE
      : resolve(process.cwd(), process.env.AGENT_BRIDGE))
    : fileURLToPath(new URL("./python-agent.py", import.meta.url));
  return new Promise((resolve, reject) => {
    const child = execFile(process.env.AGENT_PYTHON, ["-B", "-X", "utf8", bridge], {
      timeout: Number(process.env.AGENT_TIMEOUT_MS || 65000)
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr.trim() || "Python Agent 请求失败或超时"));
      try {
        resolve(JSON.parse(stdout));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.on("error", reject);
    child.stdin.end(JSON.stringify({ snapshot, options }));
  });
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\p{P}\p{Z}\s_]+/gu, "")
    .toLocaleLowerCase("zh-CN");
}

function normalizeMentionText(value) {
  // 全角「＠」等写法通过 NFKC 归一后再判断是否 @ 了刘看山。
  return String(value ?? "").normalize("NFKC");
}

function isMentionComment(comment) {
  if (!comment) return false;
  if (comment.isAgent === true) return false;
  if (comment.source === "agent") return false;
  if (comment.author === "刘看山") return false;
  if (comment.mentionsAgent === true) return true;
  return normalizeMentionText(comment.text).includes("@刘看山");
}

function hotSearchesOf(snapshot) {
  return Array.isArray(snapshot?.hotSearches)
    ? snapshot.hotSearches.filter((hot) => hot && typeof hot === "object")
    : [];
}

/**
 * 解析某篇帖子的热榜信息。
 * - hotSearches 缺失 / 为空 / 不是数组时返回 isHot: false（旧快照全部按推荐流处理）。
 * - 优先用 post.hotRank 匹配热搜榜，其次用 hotSearch.postIds 反查。
 */
function hotInfoFor(snapshot, post) {
  const hotSearches = hotSearchesOf(snapshot);
  if (!hotSearches.length) {
    return { isHot: false, hotRank: null, entry: null };
  }

  const rawRank = post.hotRank == null || post.hotRank === "" ? null : Number(post.hotRank);
  const rank = rawRank != null && Number.isFinite(rawRank) ? rawRank : null;
  const postId = String(post.id);
  const byRank = rank == null
    ? undefined
    : hotSearches.find((hot) => Number(hot.rank) === rank);
  const entry = byRank ?? hotSearches.find(
    (hot) => Array.isArray(hot.postIds) && hot.postIds.some((id) => String(id) === postId)
  ) ?? null;

  const resolvedRank = rank ?? (entry ? Number(entry.rank) : null);
  const isHot = resolvedRank != null && Number.isFinite(resolvedRank);
  return { isHot, hotRank: isHot ? resolvedRank : null, entry: isHot ? entry : null };
}

function makeCandidate({ kind, post, target = null, channel, bucket, hot }) {
  return {
    kind,
    post,
    target,
    channel,
    bucket,
    candidateId: kind === "reply"
      ? `${String(post.id)}:${String(target.id)}`
      : `${String(post.id)}:post`,
    hotRank: hot?.isHot ? hot.hotRank : null,
    hotEntry: hot?.isHot ? hot.entry : null
  };
}

function sourceLabelFor(channel) {
  return CHANNEL_LABELS[channel] ?? null;
}

function topicLabelFor(snapshot, topicId) {
  if (topicId == null || topicId === "") return null;
  const topics = Array.isArray(snapshot?.topics) ? snapshot.topics : [];
  const local = topics.find(
    (topic) => topic && String(topic.id) === String(topicId)
  );
  if (local?.label) return String(local.label);
  return DEMO_TOPIC_LABELS.get(String(topicId)) ?? null;
}

/**
 * 把候选转换成 meta.source。
 * hotRank / hotId / topicId / topicLabel 只在内容挂在热榜上时给出，
 * 否则一律为 null；mention 若发生在热榜帖下，channel 仍是 mention，但热榜字段照常给出。
 */
function sourceFor(snapshot, candidate) {
  if (!candidate) {
    return {
      channel: null,
      label: null,
      hotRank: null,
      hotId: null,
      topicId: null,
      topicLabel: null
    };
  }

  const channel = candidate.channel;
  const label = sourceLabelFor(channel);
  if (candidate.hotRank == null) {
    return {
      channel,
      label,
      hotRank: null,
      hotId: null,
      topicId: null,
      topicLabel: null
    };
  }

  const entry = candidate.hotEntry;
  const topicId = candidate.post.topicId ?? entry?.topicId ?? null;
  return {
    channel,
    label,
    hotRank: candidate.hotRank,
    hotId: entry?.id ?? null,
    topicId: topicId ?? null,
    topicLabel: topicLabelFor(snapshot, topicId)
  };
}

function collectCandidates(snapshot, order = "replies-first") {
  const history = Array.isArray(snapshot.history) ? snapshot.history : [];
  const repliedTo = new Set(
    history
      .filter((item) => item.action === "reply")
      .map((item) => String(item.reply_to_id))
  );
  const knownCommentIds = new Set(
    history
      .filter((item) => item.comment_id != null)
      .map((item) => `${String(item.post_id)}::${String(item.comment_id)}`)
  );
  const commentedPosts = new Set(
    history
      .filter((item) => item.action === "comment")
      .map((item) => String(item.post_id))
  );

  const manualReplies = [];
  const manualPosts = [];
  const mentionReplies = [];
  const mentionPosts = [];
  const otherReplies = [];
  const hotComments = [];
  const feedComments = [];

  for (const post of snapshot.posts ?? []) {
    const hot = hotInfoFor(snapshot, post);
    const postChannel = hot.isHot ? "hot" : "feed";
    let hasPendingUserComment = false;

    for (const comment of post.comments ?? []) {
      const commentKey = `${String(post.id)}::${String(comment.id)}`;
      const parentKey = `${String(post.id)}::${String(comment.parent_id)}`;
      const alreadyHandled = repliedTo.has(String(comment.id)) || knownCommentIds.has(commentKey);
      const isPendingUserComment =
        comment.source === "manual" && !alreadyHandled;

      if (isPendingUserComment) {
        hasPendingUserComment = true;
        manualReplies.push(makeCandidate({
          kind: "reply",
          post,
          target: comment,
          channel: "manual",
          bucket: "manual",
          hot
        }));
        continue;
      }

      // @我的内容优先级高于普通回复；刘看山本人发出的评论不算。
      if (isMentionComment(comment) && !alreadyHandled) {
        mentionReplies.push(makeCandidate({
          kind: "reply",
          post,
          target: comment,
          channel: "mention",
          bucket: "mention",
          hot
        }));
        continue;
      }

      if (comment.parent_id == null || !knownCommentIds.has(parentKey)) continue;
      if (alreadyHandled) continue;
      // 用户回复了刘看山的评论：channel 归并到帖子所属来源（hot / feed）。
      otherReplies.push(makeCandidate({
        kind: "reply",
        post,
        target: comment,
        channel: postChannel,
        bucket: "reply",
        hot
      }));
    }

    const userPostIsWaiting = post.source === "manual" && !hasPendingUserComment;
    if (userPostIsWaiting) {
      manualPosts.push(makeCandidate({
        kind: "comment",
        post,
        channel: "manual",
        bucket: "manual",
        hot
      }));
    } else if (!commentedPosts.has(String(post.id))) {
      if (post.mentionsAgent === true) {
        // 帖子级 mention：整篇帖子被 @，走 comment 候选。
        mentionPosts.push(makeCandidate({
          kind: "comment",
          post,
          channel: "mention",
          bucket: "mention",
          hot
        }));
      } else if (hot.isHot) {
        hotComments.push(makeCandidate({
          kind: "comment",
          post,
          channel: "hot",
          bucket: "hot",
          hot
        }));
      } else {
        feedComments.push(makeCandidate({
          kind: "comment",
          post,
          channel: "feed",
          bucket: "feed",
          hot
        }));
      }
    }
  }

  hotComments.sort((left, right) => left.hotRank - right.hotRank);

  const manualCandidates = [...manualReplies, ...manualPosts];
  const mentionCandidates = [...mentionReplies, ...mentionPosts];

  if (order === "comments-first") {
    return [
      ...manualCandidates,
      ...hotComments,
      ...feedComments,
      ...mentionReplies,
      ...mentionPosts,
      ...otherReplies
    ];
  }
  if (order === "interleave") {
    const replyPool = [...mentionReplies, ...otherReplies];
    const commentPool = [...mentionPosts, ...hotComments, ...feedComments];
    const merged = [];
    const length = Math.max(replyPool.length, commentPool.length);
    for (let index = 0; index < length; index += 1) {
      if (replyPool[index]) merged.push(replyPool[index]);
      if (commentPool[index]) merged.push(commentPool[index]);
    }
    return [...manualCandidates, ...merged];
  }
  if (order === "balanced") {
    const activity = new Map();
    for (const row of history) {
      const key = String(row.post_id);
      activity.set(key, (activity.get(key) ?? 0) + 1);
    }
    const rest = [
      ...mentionReplies,
      ...otherReplies,
      ...mentionPosts,
      ...hotComments,
      ...feedComments
    ].sort((left, right) => {
      const byActivity =
        (activity.get(String(left.post.id)) ?? 0) -
        (activity.get(String(right.post.id)) ?? 0);
      if (byActivity !== 0) return byActivity;
      const leftPriority = BUCKET_PRIORITY[left.bucket] ?? 9;
      const rightPriority = BUCKET_PRIORITY[right.bucket] ?? 9;
      return leftPriority - rightPriority;
    });
    return [...manualCandidates, ...rest];
  }
  return [
    ...manualCandidates,
    ...mentionCandidates,
    ...otherReplies,
    ...hotComments,
    ...feedComments
  ];
}

function rationaleFor(candidate) {
  switch (candidate.bucket) {
    case "manual":
      return candidate.kind === "reply"
        ? "用户刚刚留下新评论，优先接住这次互动。"
        : "用户刚刚发布新帖，优先接住这次分享。";
    case "mention":
      return "用户 @ 了刘看山，优先接住这次点名。";
    case "reply":
      return "用户回复了刘看山的评论，优先接住这段对话。";
    case "hot": {
      const rank = candidate.hotRank;
      const title = candidate.hotEntry?.title ?? candidate.post.title;
      const base = `从热搜榜 #${rank}「${title}」进入讨论。`;
      return candidate.post.signal ? `${base}${candidate.post.signal}` : base;
    }
    default:
      return "从推荐流刷到这篇讨论，话题仍有参与空间。";
  }
}

function buildReplyText(target, post) {
  const source = target?.text ?? "";
  if (target?.agentHint) {
    return target.agentHint;
  }
  if (target?.source === "manual") {
    const excerpt = source.length > 26 ? `${source.slice(0, 26)}…` : source;
    return `你提到的那句“${excerpt}”有点意思。我先站在这个细节上接着看。`;
  }
  if (post.id === "p2") {
    return "哈哈哈哈算。地图上多出来那一小段，常常才是真正走过的城市。会绕路的人，不太会把生活过成导航。";
  }
  if (source.includes("？") || source.includes("?")) {
    return "会有点慌。先给留白定一个很小的落点，比如走到住处附近那家便利店，再决定往哪边拐。";
  }
  return "这句我会记一下。很多经历当时只够笑一声，过几天才慢慢显出后劲。";
}

function buildCommentText(post) {
  if (post.agentHint) {
    return post.agentHint;
  }
  if (post.source === "manual") {
    const excerpt =
      post.title.length > 24 ? `${post.title.slice(0, 24)}…` : post.title;
    return `“${excerpt}”这个话题有点意思。越具体的问题，越容易聊出真东西。`;
  }
  if (post.id === "p1") {
    return "哈哈哈哈木工房最上头的不是做成品，是刨花一卷起来，像把乱糟糟的一天也削顺了。";
  }
  if (post.id === "p3") {
    return "第一次独行，给行程留一点空白。第一站先把住处附近走熟，心里会稳很多。";
  }
  return "这个话题还在往前走，我先看到这里，看看后面的讨论会不会翻出更有意思的细节。";
}

function actionFor(candidate) {
  if (candidate.post.id === "p4") {
    return {
      action: "skip",
      post_id: null,
      reply_to_id: null,
      text: ""
    };
  }

  if (candidate.kind === "reply") {
    return {
      action: "reply",
      post_id: candidate.post.id,
      reply_to_id: candidate.target.id,
      text: buildReplyText(candidate.target, candidate.post)
    };
  }

  return {
    action: "comment",
    post_id: candidate.post.id,
    reply_to_id: null,
    text: buildCommentText(candidate.post)
  };
}

function duplicateReason(snapshot, text) {
  const normalized = normalizeText(text);
  if (normalized.length < DUPLICATE_MIN_LENGTH) {
    return null;
  }

  for (const post of snapshot.posts ?? []) {
    for (const comment of post.comments ?? []) {
      if (normalizeText(comment.text) === normalized) {
        return `与 ${post.id}:${comment.id} 的正文重复`;
      }
    }
  }
  for (const row of snapshot.history ?? []) {
    if (normalizeText(row.text) === normalized) {
      return "与此前动作重复";
    }
  }
  return null;
}

function validateAgentAction(action) {
  if (!action || !["comment", "reply", "skip"].includes(action.action)) {
    throw new TypeError("Agent 必须返回 comment、reply 或 skip 动作");
  }
  for (const field of ["post_id", "reply_to_id", "text"]) {
    if (!(field in action)) {
      throw new TypeError(`Agent 返回的动作缺少 ${field}`);
    }
  }
  return action;
}

/**
 * 外部 Agent（Python / webhook）只返回动作时，根据快照反推来源渠道，
 * 保证 meta.source 在三种适配模式下都有值。外部 Agent 自带 meta.source 时以它为准。
 */
function inferSourceForAction(snapshot, action) {
  const posts = Array.isArray(snapshot?.posts) ? snapshot.posts : [];
  const post = action?.post_id == null
    ? null
    : posts.find((item) => String(item.id) === String(action.post_id));
  if (!post) return sourceFor(snapshot, null);

  const hot = hotInfoFor(snapshot, post);
  let channel;
  if (action.action === "reply" && action.reply_to_id != null) {
    const target = (post.comments ?? []).find(
      (comment) => String(comment.id) === String(action.reply_to_id)
    );
    if (target?.source === "manual") channel = "manual";
    else if (isMentionComment(target)) channel = "mention";
    else channel = hot.isHot ? "hot" : "feed";
  } else if (post.source === "manual") {
    channel = "manual";
  } else if (post.mentionsAgent === true) {
    channel = "mention";
  } else {
    channel = hot.isHot ? "hot" : "feed";
  }

  return sourceFor(snapshot, {
    post,
    channel,
    bucket: channel,
    hotRank: hot.isHot ? hot.hotRank : null,
    hotEntry: hot.isHot ? hot.entry : null
  });
}

async function demoAct(snapshot, options = {}) {
  if (!snapshot || !Array.isArray(snapshot.posts) || !Array.isArray(snapshot.history)) {
    throw new TypeError("snapshot 必须包含 posts 和 history 数组");
  }

  const startedAt = performance.now();
  const order = options.candidateOrder ?? "replies-first";
  const offset = Math.max(0, Number(options.candidateOffset) || 0);
  const candidates = collectCandidates(snapshot, order);
  const inspected = candidates.slice(offset, offset + 3);

  if (!inspected.length) {
    return {
      action: {
        action: "skip",
        post_id: null,
        reply_to_id: null,
        text: ""
      },
      meta: {
        adapter: "deterministic-demo",
        candidateId: null,
        rationale: "本轮没有新的可参与候选。",
        source: sourceFor(snapshot, null),
        inspected: [],
        latencyMs: Math.round(performance.now() - startedAt)
      }
    };
  }

  let selected = inspected.at(-1);
  let rationale = "浏览候选后选择参与。";
  let duplicateSkipped = null;

  for (const candidate of inspected) {
    const draft = actionFor(candidate);
    if (draft.action === "skip") {
      rationale = candidate.post.signal || "没有需要补充的新角度。";
      selected = candidate;
      break;
    }

    const duplicate = duplicateReason(snapshot, draft.text);
    if (duplicate) {
      duplicateSkipped = { candidate, reason: duplicate };
      continue;
    }
    selected = candidate;
    rationale = rationaleFor(candidate);
    break;
  }

  let action = actionFor(selected);
  if (duplicateSkipped && duplicateReason(snapshot, action.text)) {
    action = {
      action: "skip",
      post_id: null,
      reply_to_id: null,
      text: ""
    };
    rationale = duplicateSkipped.reason;
  }

  return {
    action,
    meta: {
      adapter: "deterministic-demo",
      candidateId: selected.candidateId,
      rationale,
      source: sourceFor(snapshot, selected),
      inspected: inspected.map((candidate) => ({
        candidateId: candidate.candidateId,
        postId: candidate.post.id,
        title: candidate.post.title,
        kind: candidate.kind,
        channel: candidate.channel
      })),
      latencyMs: Math.round(performance.now() - startedAt)
    }
  };
}

export async function act(snapshot, options = {}) {
  if (!process.env.AGENT_WEBHOOK_URL && !process.env.AGENT_PYTHON) {
    const result = await demoAct(snapshot, options);
    if (result.action.action !== "skip") {
      result.meta.sticker = DEMO_STICKERS.get(result.action.post_id) ?? null;
    }
    return result;
  }

  const startedAt = performance.now();
  const payload = process.env.AGENT_WEBHOOK_URL
    ? await webhookAct(snapshot, options)
    : await pythonAct(snapshot, options);
  const action = validateAgentAction(
    payload.action && typeof payload.action === "object" ? payload.action : payload
  );
  const sticker = action.action !== "skip" && typeof action.text === "string"
    ? action.text.match(STICKER_PATTERN)
    : null;
  const suppliedSticker = STICKER_TAGS.includes(payload.meta?.sticker)
    ? payload.meta.sticker
    : null;
  return {
    action: sticker ? { ...action, text: sticker[1].trimEnd() } : action,
    meta: {
      ...(payload.meta ?? {}),
      // 外部 Agent 没带来源时按快照与动作反推，保证页面三渠道标签可用。
      source: payload.meta?.source ?? inferSourceForAction(snapshot, action),
      adapter: process.env.AGENT_WEBHOOK_URL ? "http-webhook" : "local-python",
      latencyMs: Math.round(performance.now() - startedAt),
      sticker: sticker?.[2] ?? suppliedSticker
    }
  };
}

async function webhookAct(snapshot, options) {
  const response = await fetch(process.env.AGENT_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ snapshot, options }),
    signal: AbortSignal.timeout(Number(process.env.AGENT_TIMEOUT_MS || 20000))
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || `Agent 服务返回 HTTP ${response.status}`);
  }
  return payload;
}

/**
 * 生成传给 Agent 的快照帖子列表。
 * 在原字段基础上透传三渠道扩展字段：topicId、hotRank、mentionsAgent。
 */
export function getPostsForSnapshot(snapshot) {
  return (snapshot.posts ?? []).map((post) => ({
    id: post.id,
    title: post.title,
    body: post.body,
    source: post.source,
    agentHint: post.agentHint,
    // 演示数据用它补充 skip / 热搜候选的判断理由；缺失时适配层会回退到通用文案。
    signal: post.signal ?? null,
    topicId: post.topicId ?? null,
    hotRank: post.hotRank ?? null,
    mentionsAgent: Boolean(post.mentionsAgent),
    comments: (post.comments ?? []).map((comment) => ({
      id: comment.id,
      text: comment.text,
      parent_id: comment.parent_id ?? null,
      source: comment.source,
      agentHint: comment.agentHint,
      mentionsAgent: Boolean(comment.mentionsAgent)
    }))
  }));
}

export function getHistorySnapshot(snapshot) {
  return snapshot.history.map((row) => ({
    action: row.action,
    post_id: row.post_id,
    reply_to_id: row.reply_to_id,
    comment_id: row.comment_id,
    text: row.text
  }));
}

/** 生成传给 Agent 的热搜榜快照；hotSearches 缺失时返回空数组。 */
export function getHotSearchesSnapshot(snapshot) {
  const hotSearches = Array.isArray(snapshot?.hotSearches) ? snapshot.hotSearches : [];
  return hotSearches.map((hot) => ({
    id: hot.id,
    rank: hot.rank,
    title: hot.title,
    topicId: hot.topicId ?? null,
    heat: hot.heat ?? null,
    tag: hot.tag ?? null,
    summary: hot.summary ?? "",
    postIds: Array.isArray(hot.postIds) ? [...hot.postIds] : []
  }));
}

export const adapterInfo = {
  name: process.env.AGENT_WEBHOOK_URL ? "http-webhook"
    : process.env.AGENT_PYTHON ? "local-python" : "deterministic-demo",
  contractVersion: "liu-agent-v1",
  actionFields: ["action", "post_id", "reply_to_id", "text"],
  inputFields: ["posts", "history", "hotSearches"],
  description: process.env.AGENT_WEBHOOK_URL
    ? "通过 AGENT_WEBHOOK_URL 转发给外部 Agent 服务。"
    : process.env.AGENT_PYTHON
      ? "通过本地 Python Agent 调用真实模型，保留三渠道候选与 agent_demo.py 动作契约。"
      : "本地演示适配器，从推荐流、热搜榜、@我的三个来源挑选候选，行为与 agent_demo.py 的动作契约一致。"
};
