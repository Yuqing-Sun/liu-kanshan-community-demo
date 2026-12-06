import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { act } from "../server/agent-adapter.mjs";

const python = process.env.AGENT_PYTHON || "python";
const pythonAvailable =
  spawnSync(python, ["--version"], { encoding: "utf8" }).status === 0;
const stub = fileURLToPath(new URL("./fixtures/stub-python-agent.py", import.meta.url));
const failingStub = fileURLToPath(
  new URL("./fixtures/stub-python-fail.py", import.meta.url)
);
const snapshot = {
  posts: [
    {
      id: "p1",
      title: "测试帖子",
      body: "测试正文",
      comments: [{ id: "c1", text: "测试评论", parent_id: null }]
    }
  ],
  history: []
};

function restoreEnv(previous) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test(
  "python bridge returns a normalized action",
  { skip: pythonAvailable ? false : "Python is not available on PATH" },
  async () => {
    const previous = {
      AGENT_PYTHON: process.env.AGENT_PYTHON,
      AGENT_BRIDGE: process.env.AGENT_BRIDGE,
      AGENT_WEBHOOK_URL: process.env.AGENT_WEBHOOK_URL
    };
    process.env.AGENT_PYTHON = python;
    process.env.AGENT_BRIDGE = stub;
    delete process.env.AGENT_WEBHOOK_URL;
    try {
      const result = await act(snapshot, { candidateOrder: "balanced" });
      assert.equal(result.action.action, "reply");
      assert.equal(result.action.post_id, "p1");
      assert.equal(result.action.reply_to_id, "c1");
      assert.equal(result.action.text, "stub bridge reply");
      assert.equal(result.meta.sticker, "好奇");
      assert.equal(result.meta.adapter, "local-python");
      assert.ok(Number.isFinite(result.meta.latencyMs));
    } finally {
      restoreEnv(previous);
    }
  }
);

test(
  "python bridge surfaces stderr on failure",
  { skip: pythonAvailable ? false : "Python is not available on PATH" },
  async () => {
    const previous = {
      AGENT_PYTHON: process.env.AGENT_PYTHON,
      AGENT_BRIDGE: process.env.AGENT_BRIDGE,
      AGENT_WEBHOOK_URL: process.env.AGENT_WEBHOOK_URL
    };
    process.env.AGENT_PYTHON = python;
    process.env.AGENT_BRIDGE = failingStub;
    delete process.env.AGENT_WEBHOOK_URL;
    try {
      await assert.rejects(
        () => act(snapshot, { candidateOrder: "interleave" }),
        /stub bridge exploded/
      );
    } finally {
      restoreEnv(previous);
    }
  }
);
