import test from "node:test";
import assert from "node:assert/strict";

import {
  HOT_BATCH_ORDER,
  batchLabel,
  buildSuggestions,
  cycleHotBatch,
  parseRouteHash,
  routeDescriptor,
  routeHashFor,
  sortHotSearches
} from "../public/lib/app-utils.js";

test("parseRouteHash 支持空 hash、各级深链与 URL 编码", () => {
  assert.deepEqual(parseRouteHash(""), []);
  assert.deepEqual(parseRouteHash("#/"), []);
  assert.deepEqual(parseRouteHash("#/hot/hot-wood"), ["hot", "hot-wood"]);
  assert.deepEqual(parseRouteHash("#/topic/t-travel"), ["topic", "t-travel"]);
  assert.deepEqual(parseRouteHash("#/hot/hot%2Dwood"), ["hot", "hot-wood"]);
  assert.deepEqual(parseRouteHash("#/post/p1/extra"), ["post", "p1", "extra"]);
});

test("routeDescriptor 把深链映射到视图与筛选", () => {
  assert.equal(routeDescriptor("#/").view, "all");
  assert.deepEqual(routeDescriptor("#/hot"), { view: "hot", hotFilter: null, parts: ["hot"] });
  assert.deepEqual(routeDescriptor("#/hot/hot-wood"), {
    view: "hot",
    hotFilter: "hot-wood",
    parts: ["hot", "hot-wood"]
  });
  assert.deepEqual(routeDescriptor("#/topic/t-travel"), {
    view: "all",
    topicFilter: "t-travel",
    parts: ["topic", "t-travel"]
  });
  const post = routeDescriptor("#/post/p1");
  assert.equal(post.view, "all");
  assert.equal(post.postId, "p1");
  assert.equal(post.expandPost, true);
  assert.equal(routeDescriptor("#/mentions").view, "mentions");
  assert.equal(routeDescriptor("#/unknown").view, "all");
});

test("routeHashFor 生成可复用的深链", () => {
  assert.equal(routeHashFor("all"), "#/");
  assert.equal(routeHashFor("hot", { hotFilter: "hot-wood" }), "#/hot/hot-wood");
  assert.equal(routeHashFor("all", { topicFilter: "t-travel" }), "#/topic/t-travel");
  assert.equal(routeHashFor("mentions"), "#/mentions");
});

test("sortHotSearches 按 rank 排序且不修改原数组", () => {
  const source = [
    { id: "b", rank: 2 },
    { id: "a", rank: 1 },
    { id: "c", rank: 3 }
  ];
  const sorted = sortHotSearches(source);
  assert.deepEqual(sorted.map((hot) => hot.id), ["a", "b", "c"]);
  assert.deepEqual(source.map((hot) => hot.id), ["b", "a", "c"]);
});

test("cycleHotBatch 在四批之间循环", () => {
  assert.deepEqual(HOT_BATCH_ORDER, ["A", "B", "C", "D"]);
  assert.equal(cycleHotBatch("A"), "B");
  assert.equal(cycleHotBatch("B"), "C");
  assert.equal(cycleHotBatch("C"), "D");
  assert.equal(cycleHotBatch("D"), "A");
  assert.equal(cycleHotBatch("unknown"), "A");
  assert.equal(batchLabel("A"), "第 1 批");
  assert.equal(batchLabel("D"), "第 4 批");
});

test("buildSuggestions 覆盖热搜/话题/讨论并按热度排序去重截断", () => {
  const hotSearches = [
    { id: "h2", rank: 2, title: "木工房周末爆满" },
    { id: "h1", rank: 1, title: "下班后学木工为什么让人上头" }
  ];
  const topics = [{ id: "t-handwork", label: "下班后做点别的" }];
  const posts = [
    { id: "p1", title: "为什么越来越多人开始下班后学木工？", body: "磨木头" },
    { id: "p9", title: "有哪些没用但快乐的小事？", body: "木工不算" },
    { id: "p10", title: "省钱多走路", body: "没有关键词" }
  ];
  const items = buildSuggestions({
    query: "木工",
    hotSearches,
    topics,
    posts,
    limit: 6
  });
  assert.deepEqual(
    items.map((item) => `${item.type}:${item.id}`),
    ["hot:h1", "hot:h2", "post:p1", "post:p9"]
  );
  assert.equal(items[0].label, "热搜 #1");
  assert.equal(buildSuggestions({ query: "木工", hotSearches, topics, posts, limit: 2 }).length, 2);
  assert.deepEqual(buildSuggestions({ query: "   ", hotSearches, topics, posts }), []);
  assert.deepEqual(buildSuggestions({ query: "不存在关键词", hotSearches, topics, posts }), []);
});

test("buildSuggestions 话题匹配支持全角/大小写不敏感", () => {
  const items = buildSuggestions({
    query: "ai",
    hotSearches: [],
    topics: [{ id: "t-ai", label: "AI 与日常" }],
    posts: []
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].type, "topic");
});
