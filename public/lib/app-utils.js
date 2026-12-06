/**
 * 前端纯函数工具：路由解析、热搜排序/批次轮换、搜索建议。
 * 独立成模块以便 Node 单测（public/app.js 在浏览器里引用同一份代码）。
 */

export const HOT_BATCH_ORDER = ["A", "B", "C", "D"];

export function decodeRoutePart(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function parseRouteHash(hash) {
  const raw = String(hash ?? "").replace(/^#\/?/, "");
  return raw
    .split("/")
    .filter(Boolean)
    .map((part) => decodeRoutePart(part));
}

/**
 * 把 hash 解析成视图描述。
 * - #/                → { view: "all" }
 * - #/hot             → { view: "hot" }
 * - #/hot/:id         → { view: "hot", hotFilter: id }
 * - #/topic/:id       → { view: "all", topicFilter: id }
 * - #/post/:id        → { view: "all", postId: id, expandPost: true }
 * - #/mentions 等     → { view: "mentions" }（未知视图回退 all）
 */
export function routeDescriptor(hash) {
  const parts = parseRouteHash(hash);
  const knownViews = ["all", "hot", "mentions", "unseen", "visited", "liked"];
  if (!parts.length) return { view: "all", parts };
  const head = parts[0];
  if (head === "hot") {
    return { view: "hot", hotFilter: parts[1] ?? null, parts };
  }
  if (head === "topic") {
    return { view: "all", topicFilter: parts[1] ?? null, parts };
  }
  if (head === "post") {
    return { view: "all", postId: parts[1] ?? null, expandPost: true, parts };
  }
  if (knownViews.includes(head)) {
    return { view: head, parts };
  }
  return { view: "all", parts };
}

export function routeHashFor(view, { hotFilter = null, topicFilter = null } = {}) {
  if (view === "hot" && hotFilter) return `#/hot/${encodeURIComponent(hotFilter)}`;
  if (topicFilter) return `#/topic/${encodeURIComponent(topicFilter)}`;
  if (view === "all") return "#/";
  return `#/${view}`;
}

export function sortHotSearches(hotSearches) {
  return [...(hotSearches ?? [])].sort(
    (left, right) => Number(left.rank) - Number(right.rank)
  );
}

export function cycleHotBatch(batch) {
  const index = HOT_BATCH_ORDER.indexOf(batch);
  return HOT_BATCH_ORDER[(index + 1) % HOT_BATCH_ORDER.length];
}

/**
 * 搜索建议：热搜 / 话题 / 讨论三类，去重后最多 limit 条。
 */
export function buildSuggestions({
  query,
  hotSearches = [],
  topics = [],
  posts = [],
  limit = 6
}) {
  const needle = String(query ?? "").trim().toLocaleLowerCase("zh-CN");
  if (!needle) return [];
  const items = [];
  for (const hot of sortHotSearches(hotSearches)) {
    if (String(hot.title ?? "").toLocaleLowerCase("zh-CN").includes(needle)) {
      items.push({
        type: "hot",
        id: hot.id,
        label: `热搜 #${hot.rank}`,
        text: hot.title
      });
    }
  }
  for (const topic of topics) {
    if (String(topic.label ?? "").toLocaleLowerCase("zh-CN").includes(needle)) {
      items.push({
        type: "topic",
        id: topic.id,
        label: "话题",
        text: `# ${topic.label}`
      });
    }
  }
  for (const post of posts) {
    const haystack = `${post.title ?? ""} ${post.body ?? ""}`.toLocaleLowerCase("zh-CN");
    if (haystack.includes(needle)) {
      items.push({ type: "post", id: post.id, label: "讨论", text: post.title });
    }
  }
  const seen = new Set();
  return items
    .filter((item) => {
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

export function batchLabel(batch) {
  const index = HOT_BATCH_ORDER.indexOf(batch);
  return `第 ${index >= 0 ? index + 1 : 1} 批`;
}
