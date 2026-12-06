import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  act,
  adapterInfo,
  getHistorySnapshot,
  getHotSearchesSnapshot,
  getPostsForSnapshot
} from "../server/agent-adapter.mjs";
import { cloneSeedState } from "../server/demo-data.mjs";

const originalAgentEnv = {
  AGENT_PYTHON: process.env.AGENT_PYTHON,
  AGENT_WEBHOOK_URL: process.env.AGENT_WEBHOOK_URL
};
delete process.env.AGENT_PYTHON;
delete process.env.AGENT_WEBHOOK_URL;
test.after(() => {
  for (const [key, value] of Object.entries(originalAgentEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const CHANNELS = ["manual", "mention", "hot", "feed"];

function contractSnapshot(state, { includeHotSearches = true } = {}) {
  const snapshot = {
    posts: getPostsForSnapshot(state),
    history: getHistorySnapshot(state)
  };
  if (includeHotSearches) snapshot.hotSearches = getHotSearchesSnapshot(state);
  return snapshot;
}

function applyAction(state, action) {
  const post = state.posts.find((item) => item.id === action.post_id);
  if (action.action === "skip") {
    return;
  }
  const commentId = `test-${state.history.length + 1}`;
  post.comments.push({
    id: commentId,
    parent_id: action.reply_to_id,
    text: action.text
  });
  state.history.push({
    ...action,
    comment_id: commentId
  });
}

function actionsOf(results) {
  return results.map((result) => result.action.action);
}

test("适配层声明三渠道输入契约", () => {
  assert.equal(adapterInfo.contractVersion, "liu-agent-v1");
  assert.deepEqual(adapterInfo.inputFields, ["posts", "history", "hotSearches"]);
  assert.deepEqual(adapterInfo.actionFields, [
    "action",
    "post_id",
    "reply_to_id",
    "text"
  ]);
  assert.match(adapterInfo.description, /热搜/);
  assert.match(adapterInfo.description, /@我的/);
});

test("首次巡游优先接住 @ 刘看山的评论", async () => {
  const state = cloneSeedState();
  const result = await act(contractSnapshot(state));

  assert.equal(result.action.action, "reply");
  assert.equal(result.action.post_id, "p3");
  assert.equal(result.action.reply_to_id, "p3-c3");
  assert.ok(result.action.text.length > 0);
  assert.deepEqual(Object.keys(result.action).sort(), [
    "action",
    "post_id",
    "reply_to_id",
    "text"
  ]);

  // p3 在热榜 #5：channel 仍是 mention，但热榜字段照常给出。
  assert.deepEqual(result.meta.source, {
    channel: "mention",
    label: "@我的内容",
    hotRank: 5,
    hotId: "hot-travel",
    topicId: "t-travel",
    topicLabel: "一个人的旅行"
  });
  assert.equal(result.meta.rationale, "用户 @ 了刘看山，优先接住这次点名。");
  assert.deepEqual(result.meta.inspected.map((item) => item.channel), [
    "mention",
    "mention",
    "hot"
  ]);
  assert.deepEqual(result.meta.inspected.map((item) => item.candidateId), [
    "p3:p3-c3",
    "p7:p7-c3",
    "p2:p2-c3"
  ]);
});

test("种子上的 5 步巡游按 @我的 → 回复 → 热搜 推进", async () => {
  const state = cloneSeedState();
  const p4Signal = state.posts.find((post) => post.id === "p4").signal;
  const results = [];

  for (let index = 0; index < 5; index += 1) {
    const result = await act(contractSnapshot(state));
    results.push(result);
    applyAction(state, result.action);
    if (result.action.action === "skip") break;
  }

  assert.deepEqual(actionsOf(results), [
    "reply",
    "reply",
    "reply",
    "comment",
    "skip"
  ]);

  const [first, second, third, fourth, fifth] = results;

  assert.deepEqual([first.action.post_id, first.action.reply_to_id], ["p3", "p3-c3"]);
  assert.equal(first.meta.source.channel, "mention");
  assert.equal(first.meta.source.label, "@我的内容");

  assert.deepEqual([second.action.post_id, second.action.reply_to_id], ["p7", "p7-c3"]);
  assert.equal(second.meta.source.channel, "mention");
  assert.equal(second.meta.source.hotRank, 7);
  assert.equal(second.meta.source.hotId, "hot-night");

  // 用户追问刘看山的评论：channel 归并到帖子所属来源（热榜 #4）。
  assert.deepEqual([third.action.post_id, third.action.reply_to_id], ["p2", "p2-c3"]);
  assert.equal(third.meta.source.channel, "hot");
  assert.equal(third.meta.source.hotRank, 4);
  assert.equal(third.meta.source.hotId, "hot-city");
  assert.equal(third.meta.rationale, "用户回复了刘看山的评论，优先接住这段对话。");

  assert.equal(fourth.action.action, "comment");
  assert.equal(fourth.action.post_id, "p1");
  assert.equal(fourth.meta.source.channel, "hot");
  assert.equal(fourth.meta.source.hotRank, 1);
  assert.equal(fourth.meta.source.hotId, "hot-wood");
  assert.equal(fourth.meta.source.topicId, "t-handwork");
  assert.equal(fourth.meta.source.topicLabel, "下班后做点别的");
  assert.match(
    fourth.meta.rationale,
    /^从热搜榜 #1「下班后学木工为什么让人上头」进入讨论。/
  );

  // p4 热榜 #2：skip 的 rationale 使用 post.signal，但仍要带来源。
  assert.equal(fifth.action.action, "skip");
  assert.equal(fifth.action.post_id, null);
  assert.equal(fifth.meta.candidateId, "p4:post");
  assert.equal(fifth.meta.source.channel, "hot");
  assert.equal(fifth.meta.source.hotRank, 2);
  assert.equal(fifth.meta.source.hotId, "hot-ai-reply");
  assert.equal(fifth.meta.source.topicId, "t-ai");
  assert.equal(fifth.meta.source.topicLabel, "AI 与日常");
  assert.equal(fifth.meta.rationale, p4Signal);

  assert.equal(state.history.length, 5);
  assert.equal(state.history.filter((row) => row.action === "reply").length, 3);
  assert.equal(state.history.filter((row) => row.action === "comment").length, 2);
});

test("正文里的 @刘看山 与帖子级 mentionsAgent 都会进入 mention 候选", async () => {
  const textMention = {
    posts: [
      {
        id: "x1",
        title: "测试帖",
        body: "正文",
        comments: [
          { id: "x1-c1", text: "＠刘看山 你怎么看？", parent_id: null }
        ]
      }
    ],
    history: []
  };
  const textResult = await act(textMention);
  assert.equal(textResult.action.action, "reply");
  assert.equal(textResult.action.post_id, "x1");
  assert.equal(textResult.action.reply_to_id, "x1-c1");
  assert.equal(textResult.meta.source.channel, "mention");

  const postMention = {
    posts: [
      {
        id: "x2",
        title: "被 @ 的帖子",
        body: "这条帖子点名了刘看山。",
        mentionsAgent: true,
        comments: []
      }
    ],
    history: []
  };
  const postResult = await act(postMention);
  assert.equal(postResult.action.action, "comment");
  assert.equal(postResult.action.post_id, "x2");
  assert.equal(postResult.action.reply_to_id, null);
  assert.equal(postResult.meta.source.channel, "mention");
  assert.equal(postResult.meta.source.label, "@我的内容");
});

test("已被回复的 mention 评论不会重复触发", async () => {
  const state = cloneSeedState();
  state.history.push({
    action: "reply",
    post_id: "p3",
    reply_to_id: "p3-c3",
    comment_id: "liu-p3-1",
    text: "留白不是把行程空成一片。"
  });

  const result = await act(contractSnapshot(state));
  assert.equal(result.action.action, "reply");
  assert.equal(result.action.reply_to_id, "p7-c3");
  assert.equal(result.meta.source.channel, "mention");
});

test("无 hotSearches、无扩展字段的旧快照仍按推荐流处理", async () => {
  const state = cloneSeedState();
  const legacySnapshot = {
    posts: getPostsForSnapshot(state).map((post) => ({
      id: post.id,
      title: post.title,
      body: post.body,
      source: post.source,
      agentHint: post.agentHint,
      comments: post.comments.map((comment) => ({
        id: comment.id,
        text: comment.text,
        parent_id: comment.parent_id,
        source: comment.source,
        agentHint: comment.agentHint
      }))
    })),
    history: getHistorySnapshot(state)
  };

  const commentsFirst = await act(legacySnapshot, { candidateOrder: "comments-first" });
  assert.equal(commentsFirst.action.action, "comment");
  assert.equal(commentsFirst.action.post_id, "p1");
  assert.deepEqual(commentsFirst.meta.source, {
    channel: "feed",
    label: "刷到的",
    hotRank: null,
    hotId: null,
    topicId: null,
    topicLabel: null
  });
  assert.equal(
    commentsFirst.meta.rationale,
    "从推荐流刷到这篇讨论，话题仍有参与空间。"
  );
  assert.deepEqual(commentsFirst.meta.inspected.map((item) => item.channel), [
    "feed",
    "feed",
    "feed"
  ]);

  // 旧快照里正文的 @刘看山 不依赖 mentionsAgent 字段也会被识别；
  // 但没有 hotSearches 时不会给出热榜字段。
  const repliesFirst = await act(legacySnapshot);
  assert.equal(repliesFirst.action.action, "reply");
  assert.equal(repliesFirst.action.reply_to_id, "p3-c3");
  assert.equal(repliesFirst.meta.source.channel, "mention");
  assert.equal(repliesFirst.meta.source.hotRank, null);
  assert.equal(repliesFirst.meta.source.hotId, null);
  assert.equal(repliesFirst.meta.source.topicId, null);
});

test("用户新评论和用户新帖仍是最高优先的 manual 候选", async () => {
  const state = cloneSeedState();
  state.posts[0].comments.push({
    id: "user-comment-1",
    parent_id: null,
    text: "我也在学做木工，最享受闻到木屑味道的时候。",
    source: "manual"
  });

  const replyResult = await act(contractSnapshot(state));
  assert.equal(replyResult.action.action, "reply");
  assert.equal(replyResult.action.post_id, "p1");
  assert.equal(replyResult.action.reply_to_id, "user-comment-1");
  assert.match(replyResult.action.text, /木工|木屑/);
  assert.equal(replyResult.meta.source.channel, "manual");
  assert.equal(replyResult.meta.source.label, "用户新内容");

  const state2 = cloneSeedState();
  state2.history = [];
  state2.posts.unshift({
    id: "user-post-1",
    title: "周末一个人去看展，应该怎么安排时间？",
    body: "不想只看两小时就走，也不想最后累到什么都记不住。",
    source: "manual",
    comments: []
  });
  const postResult = await act(contractSnapshot(state2), {
    candidateOrder: "comments-first"
  });
  assert.equal(postResult.action.action, "comment");
  assert.equal(postResult.action.post_id, "user-post-1");
  assert.equal(postResult.action.reply_to_id, null);
  assert.ok(postResult.action.text.length > 0);
  assert.equal(postResult.meta.source.channel, "manual");
});

test("comments-first 先读热搜讨论再处理 @我的内容", async () => {
  const result = await act(contractSnapshot(cloneSeedState()), {
    candidateOrder: "comments-first"
  });
  assert.equal(result.action.action, "comment");
  assert.equal(result.action.post_id, "p1");
  assert.equal(result.meta.source.channel, "hot");
  assert.equal(result.meta.source.hotId, "hot-wood");
  assert.deepEqual(result.meta.inspected.map((item) => item.channel), [
    "hot",
    "hot",
    "hot"
  ]);
});

test("interleave 与 balanced 在新分组下仍产出合法动作", async () => {
  for (const candidateOrder of ["interleave", "balanced"]) {
    const result = await act(contractSnapshot(cloneSeedState()), { candidateOrder });
    assert.match(result.action.action, /^(comment|reply|skip)$/);
    assert.ok(CHANNELS.includes(result.meta.source.channel));
    assert.ok(result.meta.candidateId);
  }
});

test("getPostsForSnapshot 透传 topicId、hotRank、mentionsAgent", () => {
  const posts = getPostsForSnapshot(cloneSeedState());
  assert.equal(posts.length, 10);

  const p3 = posts.find((post) => post.id === "p3");
  assert.equal(p3.topicId, "t-travel");
  assert.equal(p3.hotRank, 5);
  assert.equal(p3.mentionsAgent, false);
  assert.equal(
    p3.comments.find((comment) => comment.id === "p3-c3").mentionsAgent,
    true
  );
  assert.equal(
    p3.comments.find((comment) => comment.id === "p3-c1").mentionsAgent,
    false
  );

  const p9 = posts.find((post) => post.id === "p9");
  assert.equal(p9.hotRank, null);
  assert.equal(p9.topicId, "t-life");

  const hots = getHotSearchesSnapshot(cloneSeedState());
  assert.equal(hots.length, 8);
  assert.equal(hots[0].id, "hot-wood");
  assert.equal(hots[0].rank, 1);
  assert.equal(hots[0].topicId, "t-handwork");
  assert.deepEqual(hots[0].postIds, ["p1"]);
  assert.deepEqual(getHotSearchesSnapshot({ posts: [], history: [] }), []);
});

test("无候选时返回形状完整的 skip", async () => {
  const result = await act({ posts: [], history: [] });
  assert.deepEqual(result.action, {
    action: "skip",
    post_id: null,
    reply_to_id: null,
    text: ""
  });
  assert.deepEqual(result.meta.source, {
    channel: null,
    label: null,
    hotRank: null,
    hotId: null,
    topicId: null,
    topicLabel: null
  });
  assert.deepEqual(result.meta.inspected, []);
  assert.equal(result.meta.candidateId, null);
});

test("缺少 posts 或 history 时拒绝请求", async () => {
  await assert.rejects(() => act({ posts: [] }), /posts 和 history/);
  await assert.rejects(() => act({ history: [] }), /posts 和 history/);
});

test("AGENT_WEBHOOK_URL 可以把同一份快照转交给外部 Agent", async (context) => {
  let received;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        action: {
          action: "comment",
          post_id: "p1",
          reply_to_id: null,
          text: "来自外部 Agent 的评论[表情:好耶]"
        },
        meta: { rationale: "外部服务已完成判断" }
      })
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(async () => {
    delete process.env.AGENT_WEBHOOK_URL;
    server.close();
    await once(server, "close");
  });

  const { port } = server.address();
  process.env.AGENT_WEBHOOK_URL = `http://127.0.0.1:${port}`;
  const snapshot = contractSnapshot(cloneSeedState());
  const result = await act(snapshot, { candidateOrder: "comments-first" });

  assert.equal(result.action.text, "来自外部 Agent 的评论");
  assert.equal(result.meta.sticker, "好耶");
  assert.equal(result.meta.adapter, "http-webhook");
  // 外部 Agent 未提供 meta.source 时，适配层按动作与快照反推来源（p1 在热榜 #1）。
  assert.equal(result.meta.source.channel, "hot");
  assert.equal(result.meta.source.hotId, "hot-wood");
  assert.equal(received.options.candidateOrder, "comments-first");
  assert.equal(received.snapshot.posts.length, 10);
  assert.equal(received.snapshot.hotSearches.length, 8);
  assert.equal(received.snapshot.posts[2].topicId, "t-travel");
  assert.equal(received.snapshot.posts[2].hotRank, 5);
});
