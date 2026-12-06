import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { act } from "../server/agent-adapter.mjs";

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

async function readJson(path) {
  return JSON.parse(await readFile(new URL(`../fixtures/${path}`, import.meta.url), "utf8"));
}

test("交接包中的用户评论示例可生成 reply", async () => {
  const request = await readJson("agent-request-user-comment.json");
  const result = await act(request.snapshot, request.options);
  assert.equal(result.action.action, "reply");
  assert.equal(result.action.reply_to_id, "user-comment-1");
  assert.equal(result.meta.source.channel, "manual");
  assert.equal(result.meta.source.label, "用户新内容");
});

test("交接包中的用户发帖示例可生成 comment", async () => {
  const request = await readJson("agent-request-user-post.json");
  const result = await act(request.snapshot, request.options);
  assert.equal(result.action.action, "comment");
  assert.equal(result.action.post_id, "user-post-1");
  assert.equal(result.meta.source.channel, "manual");
});

test("交接包中的热搜 + @我 示例返回 mention 来源与热榜字段", async () => {
  const request = await readJson("agent-request-hot-mention.json");
  const result = await act(request.snapshot, request.options);

  assert.equal(result.action.action, "reply");
  assert.equal(result.action.post_id, "p-hot-1");
  assert.equal(result.action.reply_to_id, "hot-c2");
  assert.ok(result.action.text.length > 0);
  assert.deepEqual(result.meta.source, {
    channel: "mention",
    label: "@我的内容",
    hotRank: 2,
    hotId: "hot-ai-reply",
    topicId: "t-ai",
    topicLabel: "AI 与日常"
  });
  assert.equal(result.meta.rationale, "用户 @ 了刘看山，优先接住这次点名。");
  assert.deepEqual(result.meta.inspected.map((item) => item.channel), [
    "mention",
    "hot",
    "feed"
  ]);
});

test("交接包中的响应示例均符合四字段动作契约", async () => {
  for (const file of [
    "agent-response-comment.json",
    "agent-response-reply.json",
    "agent-response-skip.json"
  ]) {
    const response = await readJson(file);
    assert.deepEqual(Object.keys(response.action).sort(), [
      "action",
      "post_id",
      "reply_to_id",
      "text"
    ]);
    assert.match(response.action.action, /^(comment|reply|skip)$/);
  }
});
