import {
  batchLabel,
  buildSuggestions,
  cycleHotBatch,
  routeDescriptor,
  routeHashFor as buildRouteHash,
  sortHotSearches
} from "./lib/app-utils.js";

const STORAGE_KEY = "liu-kanshan-community-demo-v2";
const THEME_KEY = "liu-demo-theme";
const HOT_REFRESH_MS = 25000;
const SHARED_POLL_MS = 10000;

function readDemoToken() {
  try {
    const fromQuery = new URLSearchParams(location.search).get("token");
    if (fromQuery) {
      localStorage.setItem("liu-demo-token", fromQuery);
      return fromQuery;
    }
    return localStorage.getItem("liu-demo-token") || "";
  } catch {
    return "";
  }
}

const DEMO_TOKEN = readDemoToken();

const STICKER_ASSETS = Object.freeze({
  "好奇": "sticker-好奇.png",
  "灵感": "sticker-灵感.png",
  "开心": "sticker-开心.png",
  "开心到飞起": "sticker-happy-fly.jpg",
  "好耶": "sticker-yay.jpg",
  "冲鸭": "sticker-go.jpg",
  "喜欢你": "sticker-like-you.jpg",
  "哼": "sticker-hmph.jpg",
  "不": "sticker-no.jpg",
  "无语": "sticker-speechless.jpg",
  "我不开心": "sticker-sad.jpg"
});

function apiHeaders(base = {}) {
  if (!DEMO_TOKEN) return base;
  return { ...base, "X-Demo-Token": DEMO_TOKEN };
}

const APP_BASE = (() => {
  const marker = "/zhihu";
  return location.pathname === marker || location.pathname.startsWith(marker + "/")
    ? marker
    : "";
})();

function appPath(path) {
  return typeof path === "string" && path.startsWith("/") ? APP_BASE + path : path;
}

function apiFetch(input, options = {}) {
  return fetch(appPath(input), { ...options, headers: apiHeaders(options.headers ?? {}) });
}

function apiUrl(path) {
  const resolved = appPath(path);
  if (!DEMO_TOKEN) return resolved;
  return `${resolved}${resolved.includes("?") ? "&" : "?"}token=${encodeURIComponent(DEMO_TOKEN)}`;
}

const elements = {
  feedList: document.querySelector("#feedList"),
  emptyState: document.querySelector("#emptyState"),
  feedTitle: document.querySelector("#feedTitle"),
  feedEyebrow: document.querySelector("#feedEyebrow"),
  searchInput: document.querySelector("#searchInput"),
  searchSuggestions: document.querySelector("#searchSuggestions"),
  topicList: document.querySelector("#topicList"),
  hotBoard: document.querySelector("#hotBoard"),
  hotList: document.querySelector("#hotList"),
  hotCount: document.querySelector("#hotCount"),
  hotBoardMore: document.querySelector("#hotBoardMore"),
  hotUpdatedAt: document.querySelector("#hotUpdatedAt"),
  hotBatchLabel: document.querySelector("#hotBatchLabel"),
  refreshHotButton: document.querySelector("#refreshHotButton"),
  swapHotButton: document.querySelector("#swapHotButton"),
  hotToggleButton: document.querySelector("#hotToggleButton"),
  hotAggregateButton: document.querySelector("#hotAggregateButton"),
  feedFilterBar: document.querySelector("#feedFilterBar"),
  feedFilterChip: document.querySelector("#feedFilterChip"),
  clearFilterButton: document.querySelector("#clearFilterButton"),
  unseenCount: document.querySelector("#unseenCount"),
  mentionCount: document.querySelector("#mentionCount"),
  syncBadge: document.querySelector("#syncBadge"),
  runButton: document.querySelector("#runButton"),
  runButtonLabel: document.querySelector(".run-button-label"),
  stepButton: document.querySelector("#stepButton"),
  mobileRunButton: document.querySelector("#mobileRunButton"),
  resetButton: document.querySelector("#resetButton"),
  emptyResetButton: document.querySelector("#emptyResetButton"),
  agentStatusText: document.querySelector("#agentStatusText"),
  agentQuote: document.querySelector("#agentQuote"),
  roundCount: document.querySelector("#roundCount"),
  interactionCount: document.querySelector("#interactionCount"),
  skipCount: document.querySelector("#skipCount"),
  processSteps: document.querySelector("#processSteps"),
  traceList: document.querySelector("#traceList"),
  traceTime: document.querySelector("#traceTime"),
  memoryList: document.querySelector("#memoryList"),
  memoryCount: document.querySelector("#memoryCount"),
  memoryLead: document.querySelector("#memoryLead"),
  sourceList: document.querySelector("#sourceList"),
  sourceMentionCount: document.querySelector("#sourceMentionCount"),
  sourceHotCount: document.querySelector("#sourceHotCount"),
  sourceFeedCount: document.querySelector("#sourceFeedCount"),
  sourceNote: document.querySelector("#sourceNote"),
  inspectedPanel: document.querySelector("#inspectedPanel"),
  inspectedCount: document.querySelector("#inspectedCount"),
  inspectedList: document.querySelector("#inspectedList"),
  browseSourceHint: document.querySelector("#browseSourceHint"),
  liveDot: document.querySelector("#liveDot"),
  adapterChip: document.querySelector("#adapterChip"),
  candidateOrder: document.querySelector("#candidateOrder"),
  agentError: document.querySelector("#agentError"),
  agentErrorText: document.querySelector("#agentErrorText"),
  retryButton: document.querySelector("#retryButton"),
  postComposer: document.querySelector("#postComposer"),
  postTitleInput: document.querySelector("#postTitleInput"),
  postBodyInput: document.querySelector("#postBodyInput"),
  postTagsInput: document.querySelector("#postTagsInput"),
  postBodyCount: document.querySelector("#postBodyCount"),
  recognitionQueue: document.querySelector("#recognitionQueue"),
  pendingSummary: document.querySelector("#pendingSummary"),
  recognizeNowButton: document.querySelector("#recognizeNowButton"),
  toastRegion: document.querySelector("#toastRegion"),
  contractDialog: document.querySelector("#contractDialog"),
  openContractButton: document.querySelector("#openContractButton"),
  openContractButtonSecondary: document.querySelector("#openContractButtonSecondary"),
  closeContractButton: document.querySelector("#closeContractButton"),
  scrollAgentButton: document.querySelector("#scrollAgentButton"),
  agentPanel: document.querySelector("#agentPanel"),
  hotDetailDialog: document.querySelector("#hotDetailDialog"),
  hotDetailTitle: document.querySelector("#hotDetailTitle"),
  hotDetailEyebrow: document.querySelector("#hotDetailEyebrow"),
  hotDetailSummary: document.querySelector("#hotDetailSummary"),
  hotDetailMeta: document.querySelector("#hotDetailMeta"),
  hotDetailList: document.querySelector("#hotDetailList"),
  hotDetailFilterButton: document.querySelector("#hotDetailFilterButton"),
  hotDetailCloseButton: document.querySelector("#hotDetailCloseButton"),
  closeHotDetailButton: document.querySelector("#closeHotDetailButton"),
  a11yAnnouncer: document.querySelector("#a11yAnnouncer"),
  notificationButton: document.querySelector("#notificationButton"),
  notificationCount: document.querySelector("#notificationCount"),
  notificationPanel: document.querySelector("#notificationPanel"),
  notificationList: document.querySelector("#notificationList"),
  notificationCloseButton: document.querySelector("#notificationCloseButton"),
  themeToggle: document.querySelector("#themeToggle"),
  dataButton: document.querySelector("#dataButton"),
  dataDialog: document.querySelector("#dataDialog"),
  dataSummary: document.querySelector("#dataSummary"),
  exportDataButton: document.querySelector("#exportDataButton"),
  importDataButton: document.querySelector("#importDataButton"),
  importDataInput: document.querySelector("#importDataInput"),
  closeDataDialogButton: document.querySelector("#closeDataDialogButton"),
  demoModeButton: document.querySelector("#demoModeButton"),
  demoPanel: document.querySelector("#demoPanel"),
  demoProgress: document.querySelector("#demoProgress"),
  demoStepTitle: document.querySelector("#demoStepTitle"),
  demoStepText: document.querySelector("#demoStepText"),
  demoPrevButton: document.querySelector("#demoPrevButton"),
  demoNextButton: document.querySelector("#demoNextButton"),
  demoExitButton: document.querySelector("#demoExitButton")
};

const ui = {
  view: "all",
  query: "",
  hotFilter: null,
  topicFilter: null,
  expandedPosts: new Set(["p2"]),
  votedComments: new Set(),
  busy: false,
  autoRun: false,
  stage: 0,
  highlightPost: null,
  adapter: null,
  lastFocusedReplyButton: null,
  lastFocusedElement: null,
  hotExpanded: false,
  suggestionIndex: -1,
  hotDetailId: null,
  hotDetailFocus: null,
  demoActive: false,
  demoStep: -1,
  demoFocus: null
};

let state = null;
let bootstrapData = null;
let hadLocalState = false;
let lastServerRev = null;
let syncAvailable = false;
let syncPushTimer = null;
let adoptingSharedState = false;
let sharedEventSource = null;
let sharedDirty = false;
let pendingSharedPayload = null;
let lastAppliedRoute = null;
let lastNotificationItems = [];

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowLabel() {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date());
}

function formatClock(timestamp) {
  if (!timestamp) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestamp));
}

function formatNumber(value) {
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
  return String(value);
}

function authorTone(name) {
  let total = 0;
  for (const character of String(name)) {
    total += character.codePointAt(0);
  }
  return ["", "author-avatar--warm", "author-avatar--green", "author-avatar--red"][
    total % 4
  ];
}

function formatHeat(value) {
  const heat = Number(value) || 0;
  if (heat >= 10_000) return `${(heat / 10_000).toFixed(1)} 万热度`;
  return `${heat} 热度`;
}

function topicById(topicId) {
  return state.topics.find((topic) => String(topic.id) === String(topicId));
}

function topicLabel(topicId) {
  return topicById(topicId)?.label ?? "";
}

function hotById(hotId) {
  return state.hotSearches.find((hot) => String(hot.id) === String(hotId));
}

function primaryHotId(post) {
  const byBatch = {
    A: post.hotId,
    B: post.hotIdAlt,
    C: post.hotIdC,
    D: post.hotIdD
  };
  return byBatch[state.hotBatch] ?? post.hotId ?? null;
}

function hotForPost(post) {
  const primaryId = primaryHotId(post);
  if (primaryId) {
    const primary = hotById(primaryId);
    if (primary) return primary;
  }
  if (post.hotRank != null) {
    const matched = state.hotSearches.find(
      (hot) => Number(hot.rank) === Number(post.hotRank)
    );
    if (matched) return matched;
  }
  return state.hotSearches.find((hot) =>
    (hot.postIds ?? []).some((postId) => String(postId) === String(post.id))
  );
}

function relatedHotPosts(hot) {
  if (!hot) return [];
  const ids = new Set((hot.postIds ?? []).map((postId) => String(postId)));
  const topicPosts = hot.topicId
    ? state.posts.filter((post) => String(post.topicId ?? "") === String(hot.topicId))
    : [];
  return state.posts.filter(
    (post) => ids.has(String(post.id)) || topicPosts.includes(post)
  );
}

function isMentionComment(comment) {
  if (!comment || comment.isAgent) return false;
  if (comment.mentionsAgent) return true;
  return String(comment.text ?? "").includes("@刘看山");
}

function postMentionsAgent(post) {
  if (post.mentionsAgent) return true;
  return String(`${post.title ?? ""} ${post.body ?? ""}`).includes("@刘看山");
}

function postsWithMentions() {
  return state.posts.filter(
    (post) =>
      postMentionsAgent(post) || post.comments.some((comment) => isMentionComment(comment))
  );
}

function mentionContentCount() {
  let total = 0;
  for (const post of state.posts) {
    if (postMentionsAgent(post)) total += 1;
    total += post.comments.filter((comment) => isMentionComment(comment)).length;
  }
  return total;
}

function hotPosts() {
  return state.posts
    .filter((post) => post.hotRank != null)
    .sort((left, right) => Number(left.hotRank) - Number(right.hotRank));
}

function renderMentionedText(value) {
  return escapeHtml(value).replaceAll("@刘看山", '<span class="mention">@刘看山</span>');
}

function initializeState(bootstrap) {
  hadLocalState = Boolean(localStorage.getItem(STORAGE_KEY));
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state = normalizeState(parsed, bootstrap);
      return;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  state = normalizeState({
    ...bootstrap.seed,
    memory: bootstrap.memory,
    rounds: 0,
    skipCount: 0,
    traces: [],
    lastAction: null,
    lastSource: null,
    lastInspected: [],
    lastCandidateId: null,
    hotUpdatedAt: null
  }, bootstrap);
}

function buildHotBatchStore(candidate, bootstrap) {
  const seedBatches = {
    A: bootstrap.seed.hotSearches,
    B: bootstrap.seed.hotSearchesAlt,
    C: bootstrap.seed.hotSearchesC,
    D: bootstrap.seed.hotSearchesD
  };
  const legacy = {
    A: candidate.hotSearches,
    B: candidate.hotSearchesAlt,
    C: candidate.hotSearchesC,
    D: candidate.hotSearchesD
  };
  const stored =
    candidate.hotBatchStore && typeof candidate.hotBatchStore === "object"
      ? candidate.hotBatchStore
      : null;
  const store = {};
  for (const key of Object.keys(seedBatches)) {
    const source =
      (stored && Array.isArray(stored[key]) && stored[key]) ||
      (Array.isArray(legacy[key]) && legacy[key]) ||
      seedBatches[key] ||
      [];
    store[key] = structuredClone(source);
  }
  return store;
}

function normalizeState(candidate, bootstrap) {
  const posts = Array.isArray(candidate.posts)
    ? candidate.posts
    : structuredClone(bootstrap.seed.posts);
  const history = Array.isArray(candidate.history)
    ? candidate.history
    : structuredClone(bootstrap.seed.history);
  const hotBatchStore = buildHotBatchStore(candidate, bootstrap);
  const hotBatch = Object.prototype.hasOwnProperty.call(
    hotBatchStore,
    candidate.hotBatch
  )
    ? candidate.hotBatch
    : "A";
  if (Array.isArray(candidate.hotSearches)) {
    hotBatchStore[hotBatch] = structuredClone(candidate.hotSearches);
  }
  return {
    posts,
    history,
    hotSearches: structuredClone(hotBatchStore[hotBatch]),
    hotBatchStore,
    hotBatch,
    topics: Array.isArray(candidate.topics)
      ? candidate.topics
      : structuredClone(bootstrap.seed.topics ?? []),
    memory: Array.isArray(candidate.memory)
      ? candidate.memory
      : structuredClone(bootstrap.memory),
    rounds: Number(candidate.rounds) || 0,
    skipCount: Number(candidate.skipCount) || 0,
    traces: Array.isArray(candidate.traces) ? candidate.traces : [],
    lastAction: candidate.lastAction ?? null,
    lastSource: candidate.lastSource ?? null,
    lastInspected: Array.isArray(candidate.lastInspected) ? candidate.lastInspected : [],
    lastCandidateId: candidate.lastCandidateId ?? null,
    hotUpdatedAt: Number(candidate.hotUpdatedAt) || null
  };
}

function serializableState() {
  return {
    posts: state.posts,
    history: state.history,
    hotSearches: state.hotSearches,
    hotBatchStore: state.hotBatchStore,
    hotBatch: state.hotBatch,
    topics: state.topics,
    memory: state.memory,
    rounds: state.rounds,
    skipCount: state.skipCount,
    traces: state.traces.slice(0, 18),
    lastAction: state.lastAction,
    lastSource: state.lastSource,
    lastInspected: state.lastInspected.slice(0, 3),
    lastCandidateId: state.lastCandidateId,
    hotUpdatedAt: state.hotUpdatedAt ?? null
  };
}

function persistState() {
  if (!state) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(serializableState()));
  scheduleSharedPush();
}

function persistLocalOnly(stateValue) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stateValue ?? serializableState()));
}

function findPost(postId) {
  return state.posts.find((post) => String(post.id) === String(postId));
}

function agentHistoryForPost(postId) {
  return state.history.filter(
    (row) => String(row.post_id) === String(postId)
  );
}

function postIsVisited(post) {
  return agentHistoryForPost(post.id).length > 0;
}

function manualCommentIsPending(comment) {
  return (
    comment.source === "manual" &&
    !state.history.some(
      (row) =>
        row.action === "reply" &&
        String(row.reply_to_id) === String(comment.id)
    )
  );
}

function pendingUserContent() {
  const posts = state.posts.filter(
    (post) => post.source === "manual" && !postIsVisited(post)
  );
  const comments = state.posts.flatMap((post) =>
    post.comments.filter(manualCommentIsPending).map((comment) => ({
      post,
      comment
    }))
  );
  return { posts, comments, total: posts.length + comments.length };
}

function visiblePosts() {
  const query = ui.query.trim().toLocaleLowerCase("zh-CN");
  let posts = state.posts.filter((post) => {
    if (ui.view === "unseen" && postIsVisited(post)) return false;
    if (ui.view === "visited" && !postIsVisited(post)) return false;
    if (ui.view === "mentions" && !postMentionsAgent(post) && !post.comments.some((comment) => isMentionComment(comment))) {
      return false;
    }
    if (ui.hotFilter) {
      const hot = hotById(ui.hotFilter);
      const linked =
        (hot?.postIds ?? []).some((postId) => String(postId) === String(post.id)) ||
        (hot?.topicId != null &&
          String(post.topicId ?? "") === String(hot.topicId));
      if (!linked) return false;
    }
    if (ui.topicFilter && String(post.topicId ?? "") !== String(ui.topicFilter)) {
      return false;
    }
    if (!query) return true;

    const hot = hotForPost(post);
    return [
      post.title,
      post.body,
      post.author,
      ...(post.tags ?? []),
      ...(post.comments.map((comment) => comment.text)),
      hot?.title ?? "",
      topicLabel(post.topicId)
    ]
      .join(" ")
      .toLocaleLowerCase("zh-CN")
      .includes(query);
  });

  if (ui.view === "hot") {
    posts = [...posts].sort(
      (left, right) => Number(left.hotRank ?? 99) - Number(right.hotRank ?? 99)
    );
  }
  if (ui.view === "liked") {
    posts = [...posts].sort((a, b) => b.votes - a.votes);
  }
  return posts;
}

function voteIcon() {
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 10v10H4V10z"></path>
      <path d="m8 19 3 2h5.8a2 2 0 0 0 2-1.7l1.1-7A2 2 0 0 0 18 10h-4l.7-3.3A2.4 2.4 0 0 0 12.4 4L8 10z"></path>
    </svg>
  `;
}

function commentIcon() {
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 5h14v11H9l-4 3z"></path>
    </svg>
  `;
}

function shareIcon() {
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="18" cy="5" r="2.5"></circle>
      <circle cx="6" cy="12" r="2.5"></circle>
      <circle cx="18" cy="19" r="2.5"></circle>
      <path d="m8.3 10.8 7.4-4.4M8.3 13.2l7.4 4.4"></path>
    </svg>
  `;
}

function chevronIcon() {
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m7 10 5 5 5-5"></path>
    </svg>
  `;
}

function renderComment(post, comment, visibleCommentIds) {
  const isAgent = Boolean(comment.isAgent);
  const isNested = comment.parent_id != null;
  const isManual = comment.source === "manual";
  const isMention = isMentionComment(comment);
  const isPending = manualCommentIsPending(comment);
  const author = comment.author || "社区用户";
  return `
    <div class="${isManual ? "manual-comment" : ""}">
    <article class="comment ${isAgent ? "is-agent" : ""} ${isNested ? "is-nested" : ""} ${isMention ? "is-mention" : ""}">
      <div class="comment__avatar ${isAgent ? "comment__avatar--agent" : ""}">
        ${
          isAgent
            ? '<img src="./assets/liu-avatar.png" alt="">'
            : escapeHtml(author.slice(0, 1))
        }
      </div>
      <div class="comment__body">
        <div class="comment__author">
          <strong>${escapeHtml(author)}</strong>
          ${isAgent ? '<span class="ai-badge">AI</span>' : ""}
          ${isMention ? '<span class="mention-badge">@ 刘看山</span>' : ""}
          ${
            isManual
              ? `<span class="pending-comment-badge">${isPending ? "待刘看山识别" : "用户评论"}</span>`
              : ""
          }
          <span>${escapeHtml(comment.createdAt || "刚刚")}</span>
        </div>
        <p class="comment__text">${renderMentionedText(comment.text)}</p>
        ${isAgent && STICKER_ASSETS[comment.sticker]
          ? `<img class="comment__sticker" src="./assets/${STICKER_ASSETS[comment.sticker]}" alt="刘看山表情包 · ${escapeHtml(comment.sticker)}" width="128" height="128" loading="lazy">`
          : ""}
        <div class="comment__actions">
          <span>赞同 ${Number(comment.likes || 0)}</span>
          ${
            isAgent
              ? `<button
                   class="comment__reply-button"
                   type="button"
                   data-reply-to="${escapeHtml(comment.id)}"
                   data-post-id="${escapeHtml(post.id)}"
                 >回复刘看山</button>`
              : `<span>${comment.parent_id != null ? "回复" : "评论"}</span>`
          }
        </div>
        ${
          isAgent && visibleCommentIds.has(String(comment.id))
            ? `
              <form class="reply-form" data-reply-form data-post-id="${escapeHtml(post.id)}" data-comment-id="${escapeHtml(comment.id)}">
                <textarea name="reply" rows="1" maxlength="280" placeholder="接一句，看看刘看山会怎么回应" aria-label="回复刘看山的评论"></textarea>
                <button type="submit">发送</button>
              </form>
            `
            : ""
        }
      </div>
    </article>
    </div>
  `;
}

function renderPost(post) {
  const expanded = ui.expandedPosts.has(String(post.id));
  const previewCount = 2;
  const shownComments = expanded
    ? post.comments
    : post.comments.slice(0, previewCount);
  const hiddenCount = post.comments.length - shownComments.length;
  const visibleCommentIds = new Set(shownComments.map((comment) => String(comment.id)));
  const hasAgentFootprint = postIsVisited(post);
  const hot = hotForPost(post);
  const mentionInPost =
    postMentionsAgent(post) || post.comments.some((comment) => isMentionComment(comment));
  const mentionBadgeText = postMentionsAgent(post) ? "@ 刘看山" : "评论里 @ 刘看山";

  return `
    <article class="post-card ${expanded ? "is-expanded" : ""} ${post.hotRank != null ? "is-hot" : ""} ${ui.highlightPost === String(post.id) ? "is-highlighted" : ""}" data-post-card="${escapeHtml(post.id)}">
      <header class="post-card__head">
        <div class="author-avatar ${authorTone(post.author)}">${escapeHtml(post.author.slice(0, 1))}</div>
        <div class="author-info">
          <div class="author-line">
            <strong>${escapeHtml(post.author)}</strong>
            <span class="author-badge">${escapeHtml(post.authorBadge || "社区用户")}</span>
            ${
              mentionInPost
                ? `<span class="mention-badge">${escapeHtml(mentionBadgeText)}</span>`
                : ""
            }
            ${
              post.source === "manual"
                ? `<span class="manual-post-badge">${postIsVisited(post) ? "已识别" : "待识别"}</span>`
                : ""
            }
          </div>
          <span class="post-time">${escapeHtml(post.createdAt)}</span>
        </div>
        <button class="post-follow" type="button">关注</button>
      </header>

      <div class="post-card__content">
        <div>
          <a class="post-title" href="#post-${escapeHtml(post.id)}" data-open-post="${escapeHtml(post.id)}">${renderMentionedText(post.title)}</a>
          <p class="post-body">${renderMentionedText(post.body)}</p>
          <div class="post-tags">
            ${
              post.topicId
                ? `<button class="post-tag post-tag--topic" type="button" data-topic-id="${escapeHtml(post.topicId)}"># ${escapeHtml(topicLabel(post.topicId))}</button>`
                : ""
            }
            ${
              hot
                ? `<button class="post-tag post-tag--hot" type="button" data-hot-id="${escapeHtml(hot.id)}">热搜 #${hot.rank}</button>`
                : ""
            }
            ${(post.tags ?? [])
              .map((tag) => `<span class="post-tag">${escapeHtml(tag)}</span>`)
              .join("")}
          </div>
        </div>
        <div class="post-visual post-visual--${escapeHtml(post.coverTone || "river")}" aria-hidden="true"></div>
      </div>

      <div class="post-card__meta">
        <button class="vote-button" type="button" data-vote="${escapeHtml(post.id)}">
          ${voteIcon()}
          <span>${formatNumber(post.votes)} 赞同</span>
        </button>
        <button class="meta-button" type="button" data-comment-toggle="${escapeHtml(post.id)}">
          ${commentIcon()}
          <span>${post.comments.length} 条评论</span>
        </button>
        <button class="meta-button" type="button" data-share="${escapeHtml(post.id)}">
          ${shareIcon()}
          <span>分享</span>
        </button>
        ${
          hasAgentFootprint
            ? `<span class="agent-footprint"><img src="./assets/liu-avatar.png" alt="">看山来过</span>`
            : ""
        }
        ${
          post.source === "manual" && !hasAgentFootprint
            ? '<span class="pending-comment-badge">等待看山发现</span>'
            : ""
        }
        <span class="post-engagement">${formatNumber(post.commentsCount || post.comments.length)} 人正在讨论</span>
      </div>

      <section class="discussion" id="post-${escapeHtml(post.id)}" aria-label="${escapeHtml(post.title)}的评论">
        <button class="discussion-toggle" type="button" data-expand-post="${escapeHtml(post.id)}">
          ${chevronIcon()}
          <span>${
            expanded
              ? "收起讨论"
              : hiddenCount > 0
                ? `展开其余 ${hiddenCount} 条讨论`
                : `查看 ${post.comments.length} 条讨论`
          }</span>
        </button>
        <div class="comment-list">
          ${shownComments
            .map((comment) => renderComment(post, comment, visibleCommentIds))
            .join("")}
          ${
            expanded
              ? `
                <form class="new-comment-form" data-new-comment-form data-post-id="${escapeHtml(post.id)}">
                  <span class="new-comment-form__avatar">我</span>
                  <div class="new-comment-form__fields">
                    <textarea name="comment" rows="1" maxlength="500" placeholder="以用户身份写下评论，刘看山会读到" aria-label="以用户身份写下评论"></textarea>
                    <button type="submit">评论</button>
                  </div>
                </form>
              `
              : ""
          }
        </div>
      </section>
    </article>
  `;
}

function renderHotBoard() {
  if (!elements.hotList) return;
  const hots = sortHotSearches(state.hotSearches);
  elements.hotList.innerHTML = hots
    .map((hot) => {
      const active = ui.hotFilter === String(hot.id);
      const linkedPosts = (hot.postIds ?? [])
        .map((postId) => state.posts.find((post) => String(post.id) === String(postId)))
        .filter(Boolean);
      const topic = topicLabel(hot.topicId);
      return `
        <li class="hot-item ${Number(hot.rank) <= 3 ? "is-top" : ""} ${active ? "is-active" : ""}">
          <button
            class="hot-item__button"
            type="button"
            data-hot-id="${escapeHtml(hot.id)}"
            aria-pressed="${active}"
            title="${escapeHtml(hot.summary ?? hot.title)}"
          >
            <span class="hot-rank">${escapeHtml(hot.rank)}</span>
            <span class="hot-item__main">
              <span class="hot-item__title">${escapeHtml(hot.title)}</span>
              <span class="hot-item__meta">${escapeHtml(topic)} · ${linkedPosts.length} 篇讨论</span>
            </span>
            <span class="hot-tag hot-tag--${escapeHtml(hot.tag)}">${escapeHtml(hot.tag)}</span>
            <span class="hot-heat">${formatHeat(hot.heat)}</span>
          </button>
        </li>
      `;
    })
    .join("");
  elements.hotCount.textContent = String(hots.length);
  if (elements.hotBatchLabel) {
    elements.hotBatchLabel.textContent = batchLabel(state.hotBatch);
  }
  elements.hotUpdatedAt.textContent = state.hotUpdatedAt
    ? `更新于 ${formatClock(state.hotUpdatedAt)}`
    : "刚刚更新";
  elements.hotToggleButton.hidden = hots.length <= 5;
  elements.hotBoard.classList.toggle("is-expanded", ui.hotExpanded);
  elements.hotToggleButton.setAttribute("aria-expanded", String(ui.hotExpanded));
  elements.hotToggleButton.textContent = ui.hotExpanded
    ? "收起热搜 ↑"
    : `展开全部 ${hots.length} 条热搜 ↓`;
}

/** 模拟热搜实时更新：热度缓慢上涨，偶尔相邻两条互换排名。 */
function refreshHotSearches({ manual = false } = {}) {
  if (!state?.hotSearches?.length) return;
  const hots = state.hotSearches;
  for (const hot of hots) {
    const growth = 1 + Math.random() * 0.05;
    hot.heat = Math.max(10_000, Math.round(Number(hot.heat || 10_000) * growth));
  }
  if (hots.length > 1 && Math.random() < 0.35) {
    const index = Math.floor(Math.random() * (hots.length - 1));
    const leftHeat = hots[index].heat;
    hots[index].heat = hots[index + 1].heat;
    hots[index + 1].heat = leftHeat;
  }
  const ordered = [...hots].sort((left, right) => Number(right.heat) - Number(left.heat));
  ordered.forEach((hot, index) => {
    hot.rank = index + 1;
  });
  syncPostHotRanks();
  state.hotBatchStore[state.hotBatch] = structuredClone(state.hotSearches);
  state.hotUpdatedAt = Date.now();
  sharedDirty = true;
  persistState();
  renderHotBoard();
  renderFeedTitle();
  renderFilterBar();
  renderFeed();
  renderSourceCard();
  elements.hotBoard.classList.add("is-refreshing");
  window.setTimeout(() => elements.hotBoard.classList.remove("is-refreshing"), 800);
  if (manual) {
    elements.refreshHotButton.classList.add("is-spinning");
    window.setTimeout(() => elements.refreshHotButton.classList.remove("is-spinning"), 650);
    showToast("热搜榜单已刷新");
    announce("热搜榜单已刷新");
  }
}

/** 在四批热搜之间轮换（两批数据共用同一批帖子/话题）。 */
function swapHotSearches() {
  const next = cycleHotBatch(state.hotBatch);
  if (!state.hotBatchStore?.[next]?.length) {
    showToast("这批热搜已经是全部内容了");
    return;
  }
  state.hotBatchStore[state.hotBatch] = structuredClone(state.hotSearches);
  state.hotBatch = next;
  state.hotSearches = structuredClone(state.hotBatchStore[next]);
  ui.hotFilter = null;
  ui.topicFilter = null;
  ui.highlightPost = null;
  syncPostHotRanks();
  state.hotUpdatedAt = Date.now();
  sharedDirty = true;
  persistState();
  renderAll();
  showToast(`已切换到${batchLabel(next)}热搜`);
  announce(`已切换到${batchLabel(next)}热搜`);
  elements.hotBoard.classList.add("is-refreshing");
  window.setTimeout(() => elements.hotBoard.classList.remove("is-refreshing"), 800);
}

/** 把帖子的 hotRank 同步成当前两批热搜里的主榜排名。 */
function syncPostHotRanks() {
  for (const post of state.posts) {
    const primary = hotById(primaryHotId(post));
    post.hotRank = primary ? primary.rank : null;
  }
}

function renderTopics() {
  if (!elements.topicList) return;
  const topics = state.topics.slice(0, 5);
  elements.topicList.innerHTML = `
    <p class="rail-label">今日话题</p>
    ${topics
      .map(
        (topic) => `
          <button
            type="button"
            data-topic-id="${escapeHtml(topic.id)}"
            class="${ui.topicFilter === String(topic.id) ? "is-active" : ""}"
            title="${escapeHtml(topic.desc ?? "")}"
          ># ${escapeHtml(topic.label)}</button>
        `
      )
      .join("")}
  `;
}

function renderFilterBar() {
  const hot = ui.hotFilter ? hotById(ui.hotFilter) : null;
  const topic = ui.topicFilter ? topicById(ui.topicFilter) : null;
  elements.feedFilterBar.hidden = !hot && !topic;
  elements.hotAggregateButton.hidden = !hot;
  if (hot) {
    elements.feedFilterChip.innerHTML = `<span class="filter-chip__mark">热搜 #${escapeHtml(hot.rank)}</span>${escapeHtml(hot.title)}`;
  } else if (topic) {
    elements.feedFilterChip.innerHTML = `<span class="filter-chip__mark">话题</span># ${escapeHtml(topic.label)}`;
  } else {
    elements.feedFilterChip.textContent = "";
  }
}

function renderFeedTitle() {
  const hot = ui.hotFilter ? hotById(ui.hotFilter) : null;
  const topic = ui.topicFilter ? topicById(ui.topicFilter) : null;
  if (hot) {
    elements.feedEyebrow.textContent = `热搜 #${hot.rank} · ${formatHeat(hot.heat)}`;
    elements.feedTitle.textContent = hot.title;
    return;
  }
  if (topic) {
    elements.feedEyebrow.textContent = topic.desc ?? "话题下的讨论";
    elements.feedTitle.textContent = `# ${topic.label}`;
    return;
  }

  const labels = {
    all: ["今天，社区里发生什么？", "推荐讨论"],
    hot: ["来自社区热搜榜", "热搜讨论"],
    mentions: ["评论里有人 @ 了刘看山", "提到我的讨论"],
    unseen: ["还没和看山打过照面的讨论", "还没逛过"],
    visited: ["刘看山停留过的讨论", "看山足迹"],
    liked: ["讨论热度最高的问题", "围观最多"]
  };
  const [eyebrow, title] = labels[ui.view] ?? labels.all;
  elements.feedEyebrow.textContent = eyebrow;
  elements.feedTitle.textContent = title;
}

function renderSourceCard() {
  const mentionTotal = mentionContentCount();
  const hotTotal = state.hotSearches.length;
  const feedTotal = state.posts.filter((post) => post.hotRank == null).length;
  elements.sourceMentionCount.textContent = String(mentionTotal);
  elements.sourceHotCount.textContent = String(hotTotal);
  elements.sourceFeedCount.textContent = String(feedTotal);
  elements.browseSourceHint.textContent = `@我 ${mentionTotal} · 热搜 ${hotTotal} · 刷到 ${feedTotal}`;
  const selected = state.lastSource?.channel ?? null;
  elements.sourceList.querySelectorAll("[data-channel]").forEach((item) => {
    item.classList.toggle("is-active", item.dataset.channel === selected);
  });
  if (state.lastSource?.label) {
    const rank = state.lastSource.hotRank != null ? `（热搜 #${state.lastSource.hotRank}）` : "";
    elements.sourceNote.textContent = `本轮选中：${state.lastSource.label}${rank}`;
  } else {
    elements.sourceNote.textContent = "巡游顺序：@我的 → 热搜 → 刷到的";
  }
}

function renderInspected() {
  const inspected = Array.isArray(state.lastInspected) ? state.lastInspected : [];
  elements.inspectedPanel.hidden = inspected.length === 0;
  if (!inspected.length) {
    elements.inspectedList.innerHTML = "";
    elements.inspectedCount.textContent = "";
    return;
  }
  const channelLabels = {
    manual: "用户",
    mention: "@我",
    hot: "热搜",
    feed: "刷到"
  };
  elements.inspectedCount.textContent = `看过 ${inspected.length} 条`;
  elements.inspectedList.innerHTML = inspected
    .map((item) => {
      const channel = item.channel ?? "feed";
      const selected =
        state.lastCandidateId != null &&
        String(item.candidateId) === String(state.lastCandidateId);
      return `
        <li class="inspected-item ${selected ? "is-selected" : ""}">
          <span class="trace-source trace-source--${escapeHtml(channel)}">${escapeHtml(channelLabels[channel] ?? channel)}</span>
          <span class="inspected-title">${escapeHtml(item.title ?? item.postId ?? "")}</span>
          <span class="inspected-kind">${item.kind === "reply" ? "回复" : "评论"}</span>
          ${selected ? '<span class="inspected-pick">本轮选中</span>' : ""}
        </li>
      `;
    })
    .join("");
}

function announce(message) {
  if (!elements.a11yAnnouncer || !message) return;
  elements.a11yAnnouncer.textContent = "";
  window.setTimeout(() => {
    elements.a11yAnnouncer.textContent = message;
  }, 40);
}

/* ---------- 深色主题 ---------- */

function applyTheme(theme, { persist = true } = {}) {
  const value = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = value;
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {
      /* 忽略隐私模式下的存储失败 */
    }
  }
  if (elements.themeToggle) {
    const dark = value === "dark";
    elements.themeToggle.setAttribute("aria-pressed", String(dark));
    elements.themeToggle.setAttribute("aria-label", dark ? "切换浅色模式" : "切换深色模式");
    elements.themeToggle.title = dark ? "切换浅色模式" : "切换深色模式";
  }
}

function initTheme() {
  let stored = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    stored = null;
  }
  applyTheme(stored === "dark" ? "dark" : "light", { persist: false });
}

function toggleTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  applyTheme(dark ? "light" : "dark");
  announce(dark ? "已切换到浅色模式" : "已切换到深色模式");
}

/* ---------- 通知中心 ---------- */

function commentIsReplied(comment) {
  return state.history.some(
    (row) =>
      row.action === "reply" && String(row.reply_to_id) === String(comment.id)
  );
}

function notificationItems() {
  const items = [];
  for (const post of state.posts) {
    for (const comment of post.comments) {
      if (isMentionComment(comment) && !commentIsReplied(comment)) {
        items.push({
          type: "mention",
          title: `@刘看山：${String(comment.text ?? "").slice(0, 36)}`,
          meta: post.title,
          postId: post.id
        });
      }
    }
    if (postMentionsAgent(post) && !postIsVisited(post)) {
      items.push({ type: "mention", title: post.title, meta: "帖子 @ 了刘看山", postId: post.id });
    }
  }
  const pending = pendingUserContent();
  for (const post of pending.posts) {
    items.push({ type: "manual", title: post.title, meta: "新帖待刘看山识别", postId: post.id });
  }
  for (const { post, comment } of pending.comments) {
    items.push({
      type: "manual",
      title: `我：${String(comment.text ?? "").slice(0, 34)}`,
      meta: `评论 · ${post.title}`,
      postId: post.id
    });
  }
  return items.slice(0, 12);
}

function renderNotifications() {
  lastNotificationItems = notificationItems();
  const count = lastNotificationItems.length;
  elements.notificationCount.hidden = count === 0;
  elements.notificationCount.textContent = String(count);
  elements.notificationButton.setAttribute(
    "aria-label",
    count ? `提醒，${count} 条待处理` : "提醒"
  );
  if (!count) {
    elements.notificationList.innerHTML =
      '<div class="notification-empty">暂时没有新提醒，社区很安静。</div>';
    return;
  }
  elements.notificationList.innerHTML = lastNotificationItems
    .map(
      (item, index) => `
        <button class="notification-item" type="button" data-notification-index="${index}">
          <span class="notification-item__type ${item.type === "manual" ? "is-manual" : ""}">
            ${item.type === "manual" ? "用户内容" : "@我"}
          </span>
          <span class="notification-item__title">${escapeHtml(item.title)}</span>
          <span class="notification-item__meta">${escapeHtml(item.meta)}</span>
        </button>
      `
    )
    .join("");
}

function setNotificationPanel(open) {
  elements.notificationPanel.hidden = !open;
  elements.notificationButton.setAttribute("aria-expanded", String(open));
  if (open) renderNotifications();
}

function toggleNotificationPanel() {
  setNotificationPanel(elements.notificationPanel.hidden);
}

/* ---------- 演示记录导出 / 导入 ---------- */

function renderDataSummary() {
  const summary = [
    ["巡游轮次", state.rounds],
    ["讨论", state.posts.length],
    ["热搜批次", batchLabel(state.hotBatch)],
    ["最近经历", state.memory.length]
  ];
  elements.dataSummary.innerHTML = summary
    .map(
      ([label, value]) =>
        `<div><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`
    )
    .join("");
}

function openDataDialog() {
  ui.lastFocusedElement = document.activeElement;
  renderDataSummary();
  if (typeof elements.dataDialog.showModal === "function") {
    elements.dataDialog.showModal();
  } else {
    elements.dataDialog.setAttribute("open", "");
  }
  elements.closeDataDialogButton.focus();
}

function closeDataDialog() {
  if (!elements.dataDialog.open) return;
  if (typeof elements.dataDialog.close === "function") {
    elements.dataDialog.close();
  } else {
    elements.dataDialog.removeAttribute("open");
  }
  if (ui.lastFocusedElement instanceof HTMLElement) {
    ui.lastFocusedElement.focus();
  }
}

function exportDemoState() {
  const payload = {
    app: "liu-kanshan-community-demo",
    version: 2,
    exportedAt: new Date().toISOString(),
    state: serializableState()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 16).replaceAll(":", "").replace("T", "-");
  link.download = `liu-demo-${stamp}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  showToast("演示记录已导出为 JSON");
  announce("演示记录已导出");
}

function importDemoState(rawText) {
  const parsed = JSON.parse(rawText);
  const payload =
    parsed && parsed.state && Array.isArray(parsed.state.posts) ? parsed.state : parsed;
  if (!payload || !Array.isArray(payload.posts) || !Array.isArray(payload.history)) {
    throw new Error("记录里缺少 posts / history 数组");
  }
  adoptingSharedState = true;
  state = normalizeState(payload, bootstrapData);
  adoptingSharedState = false;
  history.replaceState(null, "", "#/");
  lastAppliedRoute = null;
  applyRoute(true);
  persistState();
  sharedDirty = true;
  closeDataDialog();
  showToast("演示记录已导入");
  announce("演示记录已导入");
}

/* ---------- 路演模式 ---------- */

function firstHotId() {
  return state.hotSearches[0]?.id ?? null;
}

const DEMO_STEPS = [
  {
    title: "重置到干净演示数据",
    text: "先点「重置演示」，让帖子、热搜和巡游记录回到初始状态。",
    target: ".agent-card",
    run: async () => resetDemo()
  },
  {
    title: "打开热搜榜并筛选第 1 条",
    text: "社区热搜榜把 8 条热点和讨论帖连接起来；点第 1 条只看相关讨论。",
    target: "#hotBoard",
    run: async () => {
      const hotId = firstHotId();
      if (hotId) selectHot(hotId);
    }
  },
  {
    title: "刷新热搜，展示实时热度",
    text: "热度会随时间上涨，也可以点右上角刷新按钮；「更新于」显示最近更新时间。",
    target: "#hotBoard",
    run: async () => refreshHotSearches({ manual: true })
  },
  {
    title: "换一批热搜",
    text: "两批以上的热搜可以循环切换，路演可以反复点出新内容。",
    target: "#hotBoard",
    run: async () => {
      swapHotSearches();
      const hotId = firstHotId();
      if (hotId) selectHot(hotId);
    }
  },
  {
    title: "查看热搜聚合",
    text: "筛选条里的「查看热搜聚合 →」会展示热度、话题和多篇关联讨论；看完可以关闭。",
    target: "#hotAggregateButton",
    run: async () => {
      if (elements.hotDetailDialog.open) closeHotDetail();
      const hotId = ui.hotFilter ?? firstHotId();
      if (hotId) applyHotFilter(hotId);
      showToast("点筛选条里的「查看热搜聚合」查看话题聚合");
    }
  },
  {
    title: "打开「提到我」",
    text: "两条评论点名了 @刘看山；「提到我」视图会自动展开这些讨论。",
    target: "#feedList",
    run: async () => {
      if (elements.hotDetailDialog.open) closeHotDetail();
      setView("mentions");
    }
  },
  {
    title: "开始自主巡游",
    text: "刘看山会按 @我的 → 热搜 → 刷到的 顺序做 5 步判断，右侧会点亮来源。",
    target: "#agentPanel",
    run: async () => {
      if (ui.busy) return;
      startAutoRun();
    }
  },
  {
    title: "现场发一条评论",
    text: "展开 p3，在评论框里写一句带 @刘看山 的话，再点「让刘看山看看」，展示优先回应。",
    target: "#feedList",
    run: async () => {
      setRoute("#/post/p3");
      ui.expandedPosts.add("p3");
      renderAll();
      window.setTimeout(() => {
        document
          .querySelector("#post-p3 [data-new-comment-form] textarea")
          ?.focus();
      }, 300);
    }
  },
  {
    title: "展示多端同步",
    text: "再开一个浏览器窗口打开同一地址，进度会在 2 秒内同步；切走标签页也不会丢最后一步。",
    target: "#syncBadge",
    run: async () => {
      showToast("再开一个同地址窗口，几秒内会同步同一份进度");
    }
  },
  {
    title: "收尾与重置",
    text: "演示完成后点「重置演示」恢复初始数据，方便下一轮路演。",
    target: ".agent-card",
    run: async () => {
      showToast("路演脚本完成，可点「重置演示」恢复初始数据");
    }
  }
];

function renderDemoPanel() {
  if (!ui.demoActive) return;
  const index = ui.demoStep;
  elements.demoProgress.textContent =
    index < 0 ? `准备 · 共 ${DEMO_STEPS.length} 步` : `${index + 1} / ${DEMO_STEPS.length}`;
  if (index < 0) {
    elements.demoStepTitle.textContent = "准备开始";
    elements.demoStepText.textContent =
      "按“下一步”开始按脚本演示，页面会高亮当前关注的区域。";
  } else {
    const step = DEMO_STEPS[index];
    elements.demoStepTitle.textContent = step.title;
    elements.demoStepText.textContent = step.text;
  }
  elements.demoPrevButton.disabled = index < 0;
  elements.demoNextButton.textContent =
    index >= DEMO_STEPS.length - 1 ? "完成" : "下一步";
  elements.demoNextButton.disabled = ui.busy;
}

function highlightDemoTarget(selector) {
  document.querySelectorAll(".demo-target").forEach((node) => {
    node.classList.remove("demo-target");
  });
  if (!selector) return;
  const target = document.querySelector(selector);
  if (!target) return;
  target.classList.add("demo-target");
  target.scrollIntoView({ behavior: "smooth", block: "center" });
}

function startDemoMode() {
  ui.demoActive = true;
  ui.demoStep = -1;
  ui.demoFocus = document.activeElement;
  elements.demoPanel.hidden = false;
  elements.demoModeButton.setAttribute("aria-expanded", "true");
  renderDemoPanel();
  announce("已进入路演模式，按下一步开始");
}

function exitDemoMode() {
  ui.demoActive = false;
  ui.demoStep = -1;
  elements.demoPanel.hidden = true;
  elements.demoModeButton.setAttribute("aria-expanded", "false");
  document.querySelectorAll(".demo-target").forEach((node) => {
    node.classList.remove("demo-target");
  });
  if (ui.demoFocus instanceof HTMLElement) ui.demoFocus.focus();
}

async function gotoDemoStep(index) {
  if (!ui.demoActive) return;
  if (index < 0) {
    ui.demoStep = -1;
    highlightDemoTarget(null);
    renderDemoPanel();
    return;
  }
  ui.demoStep = Math.min(index, DEMO_STEPS.length - 1);
  const step = DEMO_STEPS[ui.demoStep];
  renderDemoPanel();
  highlightDemoTarget(step.target);
  try {
    await step.run?.();
  } catch (error) {
    showToast(`路演步骤出错：${error.message}`);
  }
  renderDemoPanel();
}

function nextDemoStep() {
  if (!ui.demoActive) return;
  if (ui.demoStep >= DEMO_STEPS.length - 1) {
    showToast("路演脚本已完成，可退出路演模式");
    return;
  }
  gotoDemoStep(ui.demoStep + 1);
}

function prevDemoStep() {
  if (!ui.demoActive) return;
  gotoDemoStep(Math.max(-1, ui.demoStep - 1));
}

function syncDemoControls() {
  if (!ui.demoActive || !elements.demoNextButton) return;
  elements.demoNextButton.disabled = ui.busy;
}

function renderHotDetail(hot) {
  const related = relatedHotPosts(hot);
  const topic = topicLabel(hot.topicId);
  elements.hotDetailEyebrow.textContent = `热搜 #${hot.rank} · ${hot.tag} · ${formatHeat(hot.heat)}`;
  elements.hotDetailTitle.textContent = hot.title;
  elements.hotDetailSummary.textContent = hot.summary ?? "";
  elements.hotDetailMeta.innerHTML = [
    `<span class="hot-detail-chip is-hot">热搜 #${escapeHtml(hot.rank)}</span>`,
    `<span class="hot-detail-chip">${formatHeat(hot.heat)}</span>`,
    topic ? `<span class="hot-detail-chip"># ${escapeHtml(topic)}</span>` : "",
    `<span class="hot-detail-chip">${related.length} 篇相关讨论</span>`
  ]
    .filter(Boolean)
    .join("");
  elements.hotDetailList.innerHTML = related.length
    ? related
        .map(
          (post) => `
            <article class="hot-detail-post">
              <div class="hot-detail-post__head">
                <h3 class="hot-detail-post__title">${escapeHtml(post.title)}</h3>
                <button class="inline-button" type="button" data-detail-post="${escapeHtml(post.id)}">
                  展开讨论 →
                </button>
              </div>
              <p class="hot-detail-post__excerpt">${escapeHtml(post.body)}</p>
              <div class="hot-detail-post__meta">
                <span>${escapeHtml(post.author)}</span>
                <span>${escapeHtml(post.createdAt ?? "")}</span>
                <span>${formatNumber(post.votes)} 赞同</span>
                <span>${post.comments.length} 条讨论</span>
              </div>
            </article>
          `
        )
        .join("")
    : '<p class="hot-detail-empty">这个话题暂时没有关联讨论。</p>';
  elements.hotDetailFilterButton.textContent = `只看这 ${related.length} 篇相关讨论`;
}

function openHotDetail(hotId) {
  const hot = hotById(hotId);
  if (!hot) return;
  ui.hotDetailId = String(hot.id);
  ui.hotDetailFocus = document.activeElement;
  renderHotDetail(hot);
  if (typeof elements.hotDetailDialog.showModal === "function") {
    elements.hotDetailDialog.showModal();
  } else {
    elements.hotDetailDialog.setAttribute("open", "");
  }
  elements.closeHotDetailButton.focus();
}

function closeHotDetail() {
  if (!elements.hotDetailDialog.open) return;
  if (typeof elements.hotDetailDialog.close === "function") {
    elements.hotDetailDialog.close();
  } else {
    elements.hotDetailDialog.removeAttribute("open");
  }
  if (ui.hotDetailFocus instanceof HTMLElement) {
    ui.hotDetailFocus.focus();
  }
}

function suggestionItems(query) {
  return buildSuggestions({
    query,
    hotSearches: state.hotSearches,
    topics: state.topics,
    posts: state.posts,
    limit: 6
  });
}

function renderSuggestions() {
  const items = suggestionItems(ui.query);
  ui.suggestionIndex = -1;
  if (!items.length) {
    hideSuggestions();
    return;
  }
  elements.searchSuggestions.innerHTML = items
    .map(
      (item, index) => `
        <button
          class="search-suggestion"
          type="button"
          role="option"
          aria-selected="false"
          data-suggest-type="${escapeHtml(item.type)}"
          data-suggest-id="${escapeHtml(item.id)}"
          data-suggest-index="${index}"
        >
          <span class="search-suggestion__type ${
            item.type === "hot" ? "is-hot" : item.type === "topic" ? "is-topic" : ""
          }">${escapeHtml(item.label)}</span>
          <span class="search-suggestion__text">${escapeHtml(item.text)}</span>
        </button>
      `
    )
    .join("");
  elements.searchSuggestions.hidden = false;
  elements.searchInput.setAttribute("aria-expanded", "true");
}

function hideSuggestions() {
  elements.searchSuggestions.hidden = true;
  elements.searchSuggestions.innerHTML = "";
  elements.searchInput.setAttribute("aria-expanded", "false");
  ui.suggestionIndex = -1;
}

function moveSuggestion(delta) {
  const options = [...elements.searchSuggestions.querySelectorAll(".search-suggestion")];
  if (!options.length) return;
  ui.suggestionIndex = (ui.suggestionIndex + delta + options.length) % options.length;
  options.forEach((option, index) => {
    option.classList.toggle("is-active", index === ui.suggestionIndex);
    option.setAttribute("aria-selected", String(index === ui.suggestionIndex));
  });
  options[ui.suggestionIndex].scrollIntoView({ block: "nearest" });
}

function chooseSuggestion(type, id) {
  hideSuggestions();
  elements.searchInput.value = "";
  ui.query = "";
  if (type === "hot") {
    selectHot(id);
    return;
  }
  if (type === "topic") {
    selectTopic(id);
    return;
  }
  const post = findPost(id);
  if (!post) return;
  setRoute(`#/post/${encodeURIComponent(post.id)}`);
  elements.searchInput.blur();
}

/* ---------- 多端同步：服务端共享演示状态 ---------- */

function updateSyncBadge(mode) {
  const badge = elements.syncBadge;
  if (!badge) return;
  badge.hidden = !syncAvailable;
  badge.classList.toggle("is-local", mode === "local");
  const labels = {
    synced: "多端已同步",
    "synced-flash": "刚同步",
    pending: "同步中…",
    local: "仅本机"
  };
  badge.textContent = labels[mode] ?? labels.local;
  badge.title = syncAvailable
    ? "演示进度通过 SSE 在本机浏览器标签页之间同步（服务端内存状态）"
    : "服务端共享状态不可用，当前进度只保存在本机";
  if (mode === "synced-flash") {
    window.setTimeout(() => {
      if (syncAvailable) updateSyncBadge("synced");
    }, 1800);
  }
}

async function fetchSharedState() {
  try {
    const response = await apiFetch("/api/state", { cache: "no-store" });
    if (response.status === 404) {
      syncAvailable = false;
      return null;
    }
    if (!response.ok) throw new Error();
    const body = await response.json();
    syncAvailable = true;
    return body;
  } catch {
    syncAvailable = false;
    return null;
  }
}

function scheduleSharedPush() {
  if (!syncAvailable || adoptingSharedState) return;
  sharedDirty = true;
  window.clearTimeout(syncPushTimer);
  updateSyncBadge("pending");
  syncPushTimer = window.setTimeout(pushSharedState, 700);
}

async function pushSharedState() {
  if (!syncAvailable || !state || adoptingSharedState) return;
  try {
    const response = await apiFetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: serializableState() })
    });
    if (!response.ok) throw new Error();
    const body = await response.json();
    lastServerRev = body.rev;
    sharedDirty = false;
    updateSyncBadge("synced");
  } catch {
    syncAvailable = false;
    updateSyncBadge("local");
  }
}

async function loadSharedState() {
  const shared = await fetchSharedState();
  if (!shared) {
    updateSyncBadge("local");
    return;
  }
  if (shared.state) {
    adoptingSharedState = true;
    state = normalizeState(shared.state, bootstrapData);
    adoptingSharedState = false;
    lastServerRev = shared.rev;
    persistLocalOnly(serializableState());
    updateSyncBadge("synced");
    return;
  }
  lastServerRev = shared.rev;
  if (hadLocalState) {
    await pushSharedState();
  } else {
    updateSyncBadge("synced");
  }
}

function adoptSharedState(body) {
  adoptingSharedState = true;
  if (body.state) {
    state = normalizeState(body.state, bootstrapData);
    persistLocalOnly(serializableState());
    adoptingSharedState = false;
    renderAll();
    announce("已同步其他窗口的演示进度");
  } else {
    state = normalizeState(
      {
        ...bootstrapData.seed,
        memory: bootstrapData.memory,
        rounds: 0,
        skipCount: 0,
        traces: [],
        lastAction: null,
        lastSource: null,
        lastInspected: [],
        lastCandidateId: null,
        hotUpdatedAt: null
      },
      bootstrapData
    );
    persistLocalOnly(serializableState());
    adoptingSharedState = false;
    renderAll();
    announce("其他窗口重置了演示");
  }
  lastServerRev = body.rev;
  updateSyncBadge("synced-flash");
}

function receiveSharedPayload(body) {
  if (!body || typeof body.rev !== "number") return;
  if (body.rev === lastServerRev) return;
  if (ui.busy) {
    pendingSharedPayload = body;
    return;
  }
  adoptSharedState(body);
}

async function syncPoll() {
  if (!syncAvailable) return;
  try {
    const response = await apiFetch("/api/state", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const body = await response.json();
    syncAvailable = true;
    receiveSharedPayload(body);
  } catch {
    syncAvailable = false;
    updateSyncBadge("local");
  }
}

/** SSE 推送为主，10 秒轮询作为兜底。 */
function connectSharedStream() {
  if (typeof EventSource !== "function") return;
  try {
    const source = new EventSource(apiUrl("/api/state/stream"));
    sharedEventSource = source;
    source.addEventListener("open", () => {
      syncAvailable = true;
      updateSyncBadge("synced");
    });
    source.addEventListener("state", (event) => {
      try {
        const body = JSON.parse(event.data);
        syncAvailable = true;
        receiveSharedPayload(body);
      } catch {
        /* 忽略格式错误的事件 */
      }
    });
    source.addEventListener("error", () => {
      if (source.readyState === EventSource.CLOSED) {
        sharedEventSource = null;
      }
    });
  } catch {
    sharedEventSource = null;
  }
}

/** 页面隐藏/关闭时把尚未推送的状态用 sendBeacon 落盘，避免丢掉最后一次操作。 */
function flushSharedState() {
  if (!syncAvailable || !state || !sharedDirty) return;
  const payload = JSON.stringify({ state: serializableState() });
  try {
    if (navigator.sendBeacon) {
      const sent = navigator.sendBeacon(
        apiUrl("/api/state/beacon"),
        new Blob([payload], { type: "application/json" })
      );
      if (sent) {
        sharedDirty = false;
        return;
      }
    }
  } catch {
    /* 继续走 fetch keepalive 兜底 */
  }
  apiFetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true
  }).catch(() => {});
}

async function clearSharedState() {
  if (!syncAvailable) return;
  try {
    const response = await apiFetch("/api/state", { method: "DELETE" });
    if (!response.ok) throw new Error();
    const body = await response.json();
    lastServerRev = body.rev;
    sharedDirty = false;
    updateSyncBadge("synced");
  } catch {
    syncAvailable = false;
    updateSyncBadge("local");
  }
}

function renderFeed() {
  const posts = visiblePosts();
  elements.feedList.innerHTML = posts.map(renderPost).join("");
  elements.emptyState.hidden = posts.length > 0;
  elements.feedList.hidden = posts.length === 0;

  if (ui.highlightPost) {
    requestAnimationFrame(() => {
      const card = elements.feedList.querySelector(
        `[data-post-card="${CSS.escape(ui.highlightPost)}"]`
      );
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => {
        ui.highlightPost = null;
      }, 1900);
    });
  }
}

function renderTrace() {
  if (!state.traces.length) {
    elements.traceList.innerHTML = `
      <div class="trace-empty">点击“开始自主巡游”，观察刘看山如何做决定。</div>
    `;
    elements.traceTime.textContent = "等待开始";
    return;
  }

  const channelLabels = {
    mention: "@我",
    hot: "热搜",
    feed: "刷到",
    manual: "用户"
  };
  elements.traceList.innerHTML = state.traces
    .slice(0, 7)
    .map(
      (trace) => `
        <div class="trace-item ${trace.tone ? `is-${escapeHtml(trace.tone)}` : ""}">
          <span class="trace-item__dot" aria-hidden="true"></span>
          <div>
            <p>${
              trace.channel
                ? `<span class="trace-source trace-source--${escapeHtml(trace.channel)}">${escapeHtml(channelLabels[trace.channel] ?? trace.channel)}</span>`
                : ""
            }${escapeHtml(trace.text)}</p>
            <time>${escapeHtml(trace.time)}</time>
          </div>
        </div>
      `
    )
    .join("");
  elements.traceTime.textContent = state.traces[0].time;
}

function renderMemory() {
  elements.memoryCount.textContent = `${state.memory.length} 条`;
  if (state.memory.length) {
    elements.memoryLead.textContent = "记得上一轮发生过的讨论";
  }
  elements.memoryList.innerHTML = state.memory
    .slice(0, 3)
    .map((memory) => {
      const mark =
        memory.action === "reply" ? "回" : memory.action === "skip" ? "略" : "评";
      return `
        <div class="memory-item">
          <span class="memory-item__icon">${mark}</span>
          <div>
            <strong>${escapeHtml(memory.title)}</strong>
            <p>${escapeHtml(memory.text)}</p>
          </div>
        </div>
      `;
    })
    .join("");
}

function showAgentError(message) {
  elements.agentErrorText.textContent = message;
  elements.agentError.hidden = false;
}

function clearAgentError() {
  elements.agentErrorText.textContent = "";
  elements.agentError.hidden = true;
}

function renderStats() {
  const interactionCount = state.history.filter(
    (row) => row.action === "comment" || row.action === "reply"
  ).length;
  elements.roundCount.textContent = String(state.rounds);
  elements.interactionCount.textContent = String(interactionCount);
  elements.skipCount.textContent = String(state.skipCount);

  const unseen = state.posts.filter((post) => !postIsVisited(post)).length;
  elements.unseenCount.textContent = String(unseen);
  elements.mentionCount.textContent = String(mentionContentCount());

  if (ui.busy) {
    elements.agentStatusText.textContent = "正在浏览三个内容来源";
    elements.liveDot.classList.add("is-live");
  } else if (state.lastAction?.action === "skip") {
    elements.agentStatusText.textContent = "安静地路过了一场讨论";
    elements.liveDot.classList.remove("is-live");
  } else if (state.rounds > 0) {
    const statusByChannel = {
      mention: "刚回应了一次 @ 刘看山",
      hot: "刚从热搜榜加入了讨论",
      feed: "刚从推荐流加入了讨论",
      manual: "刚处理了用户的新内容"
    };
    elements.agentStatusText.textContent =
      statusByChannel[state.lastSource?.channel] ?? "刚和大家聊了几句";
    elements.liveDot.classList.remove("is-live");
  } else {
    elements.agentStatusText.textContent = "在社区边缘观察";
    elements.liveDot.classList.remove("is-live");
  }

  elements.runButton.classList.toggle("is-busy", ui.busy);
  elements.runButton.disabled = ui.busy && !ui.autoRun;
  elements.stepButton.disabled = ui.busy;
  elements.mobileRunButton.disabled = ui.busy;
  elements.retryButton.disabled = ui.busy;
  syncDemoControls();
  elements.agentPanel.setAttribute("aria-busy", String(ui.busy));
  elements.runButtonLabel.textContent = ui.autoRun ? "停止巡游" : "开始自主巡游";

  if (state.lastAction?.text) {
    elements.agentQuote.textContent = `“${state.lastAction.text}”`;
  } else if (state.lastAction?.action === "skip") {
    elements.agentQuote.textContent = "这条先路过，没有非说不可的话。";
  }
}

function renderStage() {
  const steps = [...elements.processSteps.querySelectorAll("li")];
  for (const step of steps) {
    const index = Number(step.dataset.stage);
    step.classList.toggle("is-active", ui.busy && index === ui.stage);
    step.classList.toggle(
      "is-complete",
      ui.stage > index || (ui.stage === 4 && index <= 4) || (!ui.busy && ui.stage === 4)
    );
  }
}

function renderViews() {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === ui.view);
  });
}

function renderRecognitionQueue() {
  const pending = pendingUserContent();
  elements.recognitionQueue.hidden = pending.total === 0;
  if (!pending.total) return;

  const parts = [];
  if (pending.comments.length) {
    parts.push(`${pending.comments.length} 条评论`);
  }
  if (pending.posts.length) {
    parts.push(`${pending.posts.length} 篇帖子`);
  }
  elements.pendingSummary.textContent = `有 ${parts.join("、")}等待刘看山识别`;
  elements.recognizeNowButton.disabled = ui.busy;
}

function renderAll() {
  renderViews();
  renderTopics();
  renderHotBoard();
  renderFeedTitle();
  renderFilterBar();
  renderFeed();
  renderRecognitionQueue();
  renderStats();
  renderStage();
  renderTrace();
  renderMemory();
  renderSourceCard();
  renderInspected();
  renderNotifications();
  syncDemoControls();
}

function addTrace(text, tone = "", source = null) {
  state.traces.unshift({
    text,
    tone,
    channel: source?.channel ?? null,
    label: source?.label ?? null,
    time: nowLabel()
  });
  state.traces = state.traces.slice(0, 18);
  renderTrace();
}

function setStage(stage) {
  ui.stage = stage;
  renderStage();
  renderStats();
}

function showToast(text) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.innerHTML = `<img src="./assets/liu-avatar.png" alt="">${escapeHtml(text)}`;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function snapshotForAgent() {
  return {
    posts: state.posts.map((post) => ({
      id: post.id,
      title: post.title,
      body: post.body,
      source: post.source ?? null,
      agentHint: post.agentHint ?? null,
      signal: post.signal ?? null,
      topicId: post.topicId ?? null,
      hotRank: post.hotRank ?? null,
      mentionsAgent: Boolean(post.mentionsAgent),
      comments: post.comments.map((comment) => ({
        id: comment.id,
        text: comment.text,
        parent_id: comment.parent_id ?? null,
        source: comment.source ?? null,
        agentHint: comment.agentHint ?? null,
        mentionsAgent: Boolean(comment.mentionsAgent)
      }))
    })),
    history: state.history.map((row) => ({
      action: row.action,
      post_id: row.post_id,
      reply_to_id: row.reply_to_id ?? null,
      comment_id: row.comment_id,
      text: row.text
    })),
    hotSearches: state.hotSearches.map((hot) => ({
      id: hot.id,
      rank: hot.rank,
      title: hot.title,
      topicId: hot.topicId ?? null,
      heat: hot.heat ?? null,
      tag: hot.tag ?? null,
      summary: hot.summary ?? "",
      postIds: [...(hot.postIds ?? [])]
    })),
    topics: state.topics.map((topic) => ({
      id: topic.id,
      label: topic.label
    }))
  };
}

async function requestAgentAction() {
  const timeoutSignal =
    typeof globalThis.AbortSignal?.timeout === "function"
      ? globalThis.AbortSignal.timeout(70000)
      : undefined;
  const response = await apiFetch("/api/agent/act", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      snapshot: snapshotForAgent(),
      options: {
        candidateOrder: elements.candidateOrder.value
      }
    }),
    signal: timeoutSignal
  });

  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || "Agent 请求失败");
  }
  validateAction(body.action);
  return body;
}

function validateAction(action) {
  if (!action || !["comment", "reply", "skip"].includes(action.action)) {
    throw new Error("Agent 返回了不支持的动作");
  }
  for (const field of ["post_id", "reply_to_id", "text"]) {
    if (!(field in action)) {
      throw new Error(`Agent 返回的动作缺少 ${field}`);
    }
  }
}

function createAgentCommentId() {
  const suffix =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10);
  return `liu-${Date.now()}-${suffix}`;
}

function applyAgentAction(response) {
  const action = response.action;
  const meta = response.meta ?? {};
  const source = meta.source ?? null;
  state.rounds += 1;
  state.lastAction = action;
  state.lastSource = source;
  state.lastInspected = Array.isArray(meta.inspected) ? meta.inspected.slice(0, 3) : [];
  state.lastCandidateId = meta.candidateId ?? null;

  if (action.action === "skip") {
    state.skipCount += 1;
    const selectedPostId = String(meta.candidateId ?? "").split(":")[0];
    const skippedPost = findPost(selectedPostId);
    state.memory.unshift({
      id: `memory-${Date.now()}`,
      postId: selectedPostId || null,
      action: "skip",
      title: skippedPost?.title || "一次没有参与的讨论",
      text: meta.rationale || "浏览后决定不发表评论。",
      source: source?.label ?? null
    });
    addTrace("这次决定不插话，安静路过。", "skip", source);
    showToast("刘看山看过这条讨论，这次选择不插话");
  } else {
    const post = findPost(action.post_id);
    if (!post) {
      throw new Error(`Agent 指向的帖子 ${action.post_id} 不存在`);
    }

    const commentId = createAgentCommentId();
    post.comments.push({
      id: commentId,
      parent_id: action.reply_to_id ?? null,
      text: action.text,
      sticker: meta.sticker ?? null,
      author: "刘看山",
      isAgent: true,
      createdAt: "刚刚",
      likes: 0
    });
    post.commentsCount = Number(post.commentsCount || post.comments.length - 1) + 1;

    state.history.push({
      action: action.action,
      post_id: action.post_id,
      reply_to_id: action.reply_to_id ?? null,
      comment_id: commentId,
      text: action.text
    });

    state.memory.unshift({
      id: `memory-${Date.now()}`,
      postId: action.post_id,
      action: action.action,
      title: post.title,
      text:
        action.action === "reply"
          ? `接住了 ${action.reply_to_id} 的追问：${action.text}`
          : action.text,
      source: source?.label ?? null
    });

    ui.expandedPosts.add(String(post.id));
    ui.highlightPost = String(post.id);
    addTrace(
      `${action.action === "reply" ? "回复了" : "参与了"}《${post.title}》`,
      "action",
      source
    );
    const sourceLabels = {
      mention: "刘看山回应了一次 @ 它的内容",
      hot: "刘看山从热搜榜加入了讨论",
      feed: "刘看山从推荐流加入了讨论",
      manual: "刘看山处理了用户的新内容"
    };
    showToast(
      sourceLabels[source?.channel] ??
        (action.action === "reply" ? "刘看山接住了一次追问" : "刘看山加入了这场讨论")
    );
  }

  state.memory = state.memory.slice(0, 12);
  persistState();
  announce(
    action.action === "skip"
      ? "刘看山跳过了一条讨论"
      : `刘看山${source?.label ?? ""}${action.action === "reply" ? "回复了一条评论" : "参与了一条讨论"}`
  );
}

async function runStep({ fromAuto = false } = {}) {
  if (ui.busy) return null;

  clearAgentError();
  ui.busy = true;
  ui.stage = 1;
  renderAll();
  addTrace("从记忆里翻出上一轮参加过的讨论。");
  await wait(360);

  setStage(2);
  addTrace("开始刷推荐流、翻热搜，看看有没有人 @ 刘看山。");
  await wait(420);

  try {
    const response = await requestAgentAction();
    setStage(3);
    const latency = Number(response.meta?.latencyMs);
    if (Number.isFinite(latency)) {
      addTrace(`判断耗时 ${Math.round(latency)} ms。`);
    }
    addTrace(response.meta?.rationale || "完成候选判断。");
    await wait(420);

    applyAgentAction(response);
    clearAgentError();
    setStage(4);
    renderAll();
    await wait(360);

    if (!fromAuto) {
      ui.stage = 0;
      renderStage();
    }
    return response;
  } catch (error) {
    addTrace(`这次巡游中断：${error.message}`, "skip");
    showAgentError(`这次巡游中断：${error.message}`);
    showToast(`巡游失败：${error.message}`);
    ui.stage = 0;
    return null;
  } finally {
    ui.busy = false;
    renderAll();
    if (pendingSharedPayload) {
      const payload = pendingSharedPayload;
      pendingSharedPayload = null;
      receiveSharedPayload(payload);
    }
  }
}

async function startAutoRun() {
  if (ui.autoRun) {
    ui.autoRun = false;
    elements.runButtonLabel.textContent = "开始自主巡游";
    showToast("已停止自动巡游");
    return;
  }
  if (ui.busy) return;

  ui.autoRun = true;
  renderStats();
  let actionCount = 0;
  while (ui.autoRun && actionCount < 6) {
    const result = await runStep({ fromAuto: true });
    if (!result) break;
    actionCount += 1;
    if (result.action.action === "skip") break;
    await wait(520);
  }
  ui.autoRun = false;
  ui.busy = false;
  ui.stage = 0;
  renderAll();
  if (actionCount > 0) {
    showToast(`本轮巡游结束，共完成 ${actionCount} 次判断`);
  }
}

function setRoute(route, { replace = false } = {}) {
  const target = route.startsWith("#") ? route : `#${route}`;
  if (location.hash === target) {
    applyRoute(true);
    return;
  }
  if (replace) history.replaceState(null, "", target);
  else history.pushState(null, "", target);
  applyRoute(true);
}

function applyRoute(force = false) {
  const route = location.hash || "#/";
  if (!force && route === lastAppliedRoute) return;
  lastAppliedRoute = route;
  const descriptor = routeDescriptor(route);
  ui.hotFilter = null;
  ui.topicFilter = null;
  ui.query = "";
  elements.searchInput.value = "";
  ui.view = descriptor.view;

  if (descriptor.hotFilter) {
    const hot = hotById(descriptor.hotFilter);
    if (hot) {
      ui.hotFilter = String(hot.id);
      ui.highlightPost = String(hot.postIds?.[0] ?? "");
    }
  }
  if (descriptor.topicFilter) {
    const topic = topicById(descriptor.topicFilter);
    if (topic) {
      ui.topicFilter = String(topic.id);
      const first = state.posts.find(
        (post) => String(post.topicId ?? "") === String(topic.id)
      );
      ui.highlightPost = first ? String(first.id) : null;
    }
  }
  if (descriptor.postId) {
    const post = findPost(descriptor.postId);
    ui.view = "all";
    if (post) {
      ui.expandedPosts.add(String(post.id));
      ui.highlightPost = String(post.id);
    }
  }
  if (ui.view === "mentions") {
    for (const post of postsWithMentions()) {
      ui.expandedPosts.add(String(post.id));
    }
  }
  renderAll();
}

function setView(view) {
  setRoute(buildRouteHash(view));
}

function applyHotFilter(hotId) {
  const hot = hotById(hotId);
  if (!hot) return;
  ui.highlightPost = String(hot.postIds?.[0] ?? "");
  setRoute(`#/hot/${encodeURIComponent(hot.id)}`);
}

function selectHot(hotId) {
  const hot = hotById(hotId);
  if (!hot) return;
  if (ui.hotFilter === String(hot.id)) {
    clearFeedFilters();
    return;
  }
  applyHotFilter(hot.id);
  showToast(`只看热搜 #${hot.rank} 带出来的讨论`);
}

function selectTopic(topicId) {
  const topic = topicById(topicId);
  if (!topic) return;
  if (ui.topicFilter === String(topic.id)) {
    clearFeedFilters();
    return;
  }
  setRoute(`#/topic/${encodeURIComponent(topic.id)}`);
  showToast(`只看话题 #${topic.label}`);
}

function clearFeedFilters() {
  setRoute("#/");
}

function togglePost(postId) {
  const key = String(postId);
  if (ui.expandedPosts.has(key)) {
    ui.expandedPosts.delete(key);
  } else {
    ui.expandedPosts.add(key);
  }
  renderFeed();
}

function submitReply(form) {
  const post = findPost(form.dataset.postId);
  const replyTarget = form.dataset.commentId;
  const textarea = form.elements.reply;
  const text = textarea.value.trim();
  if (!post || !text) {
    textarea.focus();
    return;
  }

  post.comments.push({
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    parent_id: replyTarget,
    text,
    author: "我",
    source: "manual",
    mentionsAgent: /@刘看山/.test(text),
    agentHint:
      text.includes("？") || text.includes("?")
        ? "我接住你的问题。这个角度还可以继续往下聊，你当时最想知道哪一部分？"
        : "我看到了你补充的这句话。先把你的意思接住，再慢一点聊。",
    createdAt: "刚刚",
    likes: 0
  });
  post.commentsCount = Number(post.commentsCount || 0) + 1;
  ui.expandedPosts.add(String(post.id));
  ui.highlightPost = String(post.id);
  persistState();
  renderAll();
  showToast(
    /@刘看山/.test(text)
      ? "回复里 @ 了刘看山，下一轮会优先看到"
      : "回复已发布，下一轮刘看山会看到它"
  );
}

function createUserId(prefix) {
  const suffix =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${suffix}`;
}

function submitPost(form) {
  const title = strings(form.elements.title.value);
  const body = strings(form.elements.body.value);
  if (!title || !body) {
    (!title ? form.elements.title : form.elements.body).focus();
    return;
  }

  const tags = form.elements.tags.value
    .split(/[\s,，#]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 4);
  const tones = ["river", "wood", "mountain", "night"];
  const mentionsAgent = /@刘看山/.test(`${title} ${body}`);
  const post = {
    id: createUserId("user-post"),
    title,
    body,
    author: "我",
    authorBadge: "当前用户",
    createdAt: "刚刚",
    votes: 0,
    commentsCount: 0,
    tags: tags.length ? tags : ["我的问题"],
    topicId: null,
    coverTone: tones[state.posts.length % tones.length],
    comments: [],
    source: "manual",
    mentionsAgent,
    signal: "这是用户刚刚发布的新内容，等待刘看山识别。"
  };

  state.posts.unshift(post);
  ui.view = "all";
  ui.query = "";
  ui.expandedPosts.add(String(post.id));
  ui.highlightPost = String(post.id);
  elements.searchInput.value = "";
  form.reset();
  elements.postBodyCount.textContent = "0 / 1200";
  persistState();
  renderAll();
  showToast(
    mentionsAgent
      ? "问题已发布，并 @ 了刘看山，会优先被看到"
      : "问题已发布，已经放进刘看山的识别队列"
  );
}

function submitPostComment(form) {
  const post = findPost(form.dataset.postId);
  const textarea = form.elements.comment;
  const text = strings(textarea.value);
  if (!post || !text) {
    textarea.focus();
    return;
  }

  const excerpt = text.length > 24 ? `${text.slice(0, 24)}…` : text;
  const mentionsAgent = /@刘看山/.test(text);
  post.comments.push({
    id: createUserId("user-comment"),
    parent_id: null,
    text,
    author: "我",
    source: "manual",
    mentionsAgent,
    agentHint: `我看到你提到“${excerpt}”。这个细节值得接着聊，你最想让大家回应的哪一部分？`,
    createdAt: "刚刚",
    likes: 0
  });
  post.commentsCount = Number(post.commentsCount || 0) + 1;
  ui.expandedPosts.add(String(post.id));
  ui.highlightPost = String(post.id);
  persistState();
  renderAll();
  showToast(
    mentionsAgent
      ? "评论里 @ 了刘看山，下一轮会优先回应"
      : "评论已发布，刘看山下一次巡游会优先读到"
  );
}

function strings(value) {
  return String(value ?? "").trim();
}

async function resetDemo() {
  const response = await apiFetch("/api/bootstrap");
  if (!response.ok) {
    showToast("重置失败，请刷新页面");
    return;
  }
  const bootstrap = await response.json();
  await clearSharedState();
  localStorage.removeItem(STORAGE_KEY);
  initializeState(bootstrap);
  state.lastSource = null;
  state.lastInspected = [];
  state.lastCandidateId = null;
  state.hotUpdatedAt = null;
  state.hotBatch = "A";
  state.hotSearches = structuredClone(state.hotBatchStore.A);
  ui.view = "all";
  ui.query = "";
  ui.hotFilter = null;
  ui.topicFilter = null;
  ui.hotExpanded = false;
  ui.expandedPosts = new Set(["p2"]);
  ui.votedComments.clear();
  ui.busy = false;
  ui.autoRun = false;
  ui.stage = 0;
  ui.highlightPost = null;
  elements.searchInput.value = "";
  elements.candidateOrder.value = "replies-first";
  clearAgentError();
  elements.postComposer.reset();
  elements.postBodyCount.textContent = "0 / 1200";
  history.replaceState(null, "", "#/");
  lastAppliedRoute = null;
  applyRoute(true);
  showToast("演示数据已恢复");
}

function openContractDialog() {
  ui.lastFocusedElement = document.activeElement;
  if (typeof elements.contractDialog.showModal === "function") {
    elements.contractDialog.showModal();
  } else {
    elements.contractDialog.setAttribute("open", "");
  }
  elements.closeContractButton.focus();
}

function closeContractDialog() {
  if (!elements.contractDialog.open) return;
  elements.contractDialog.close();
  if (ui.lastFocusedElement instanceof HTMLElement) {
    ui.lastFocusedElement.focus();
  }
}

function bindEvents() {
  elements.feedList.addEventListener("click", (event) => {
    const hotChip = event.target.closest("[data-hot-id]");
    if (hotChip) {
      selectHot(hotChip.dataset.hotId);
      return;
    }

    const topicChip = event.target.closest("[data-topic-id]");
    if (topicChip) {
      selectTopic(topicChip.dataset.topicId);
      return;
    }

    const voteButton = event.target.closest("[data-vote]");
    if (voteButton) {
      const post = findPost(voteButton.dataset.vote);
      ui.votedComments.add(voteButton.dataset.vote);
      voteButton.classList.toggle("is-voted", !voteButton.classList.contains("is-voted"));
      post.votes += voteButton.classList.contains("is-voted") ? 1 : -1;
      voteButton.querySelector("span").textContent = `${formatNumber(post.votes)} 赞同`;
      persistState();
      return;
    }

    const expandButton = event.target.closest("[data-expand-post]");
    if (expandButton) {
      togglePost(expandButton.dataset.expandPost);
      return;
    }

    const titleLink = event.target.closest("[data-open-post]");
    if (titleLink) {
      event.preventDefault();
      setRoute(`#/post/${encodeURIComponent(titleLink.dataset.openPost)}`);
      return;
    }

    const commentToggle = event.target.closest("[data-comment-toggle]");
    if (commentToggle) {
      ui.expandedPosts.add(String(commentToggle.dataset.commentToggle));
      renderFeed();
      requestAnimationFrame(() => {
        const section = document.querySelector(
          `#post-${CSS.escape(commentToggle.dataset.commentToggle)}`
        );
        section?.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(() => {
          section?.querySelector("[data-new-comment-form] textarea")?.focus();
        }, 350);
      });
      return;
    }

    const shareButton = event.target.closest("[data-share]");
    if (shareButton) {
      showToast("这是演示社区，分享链接已经复制到当前幻想里");
      return;
    }

    const replyButton = event.target.closest("[data-reply-to]");
    if (replyButton) {
      const form = replyButton
        .closest(".comment")
        ?.querySelector("[data-reply-form]");
      if (form) {
        form.querySelector("textarea").focus();
        form.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  });

  elements.feedList.addEventListener("submit", (event) => {
    const replyForm = event.target.closest("[data-reply-form]");
    if (replyForm) {
      event.preventDefault();
      submitReply(replyForm);
      return;
    }
    const commentForm = event.target.closest("[data-new-comment-form]");
    if (commentForm) {
      event.preventDefault();
      submitPostComment(commentForm);
    }
  });

  elements.postComposer.addEventListener("submit", (event) => {
    event.preventDefault();
    submitPost(elements.postComposer);
  });

  elements.postBodyInput.addEventListener("input", () => {
    elements.postBodyCount.textContent = `${elements.postBodyInput.value.length} / 1200`;
  });

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  elements.hotList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hot-id]");
    if (button) {
      selectHot(button.dataset.hotId);
    }
  });

  elements.topicList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-topic-id]");
    if (button) {
      selectTopic(button.dataset.topicId);
    }
  });

  elements.clearFilterButton.addEventListener("click", clearFeedFilters);

  elements.hotAggregateButton.addEventListener("click", () => {
    if (ui.hotFilter) openHotDetail(ui.hotFilter);
  });

  elements.refreshHotButton.addEventListener("click", () => {
    refreshHotSearches({ manual: true });
  });

  elements.swapHotButton.addEventListener("click", swapHotSearches);

  window.addEventListener("popstate", () => applyRoute());
  window.addEventListener("hashchange", () => applyRoute());
  window.addEventListener("pagehide", flushSharedState);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSharedState();
  });

  elements.hotToggleButton.addEventListener("click", () => {
    ui.hotExpanded = !ui.hotExpanded;
    renderHotBoard();
  });

  elements.hotBoardMore.addEventListener("click", () => {
    setView("hot");
    elements.feedList.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  elements.hotDetailFilterButton.addEventListener("click", () => {
    const hotId = ui.hotDetailId;
    closeHotDetail();
    if (hotId) applyHotFilter(hotId);
  });
  elements.hotDetailCloseButton.addEventListener("click", closeHotDetail);
  elements.closeHotDetailButton.addEventListener("click", closeHotDetail);
  elements.hotDetailDialog.addEventListener("click", (event) => {
    if (event.target === elements.hotDetailDialog) closeHotDetail();
  });
  elements.hotDetailList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-detail-post]");
    if (!button) return;
    const postId = button.dataset.detailPost;
    const hotId = ui.hotDetailId;
    closeHotDetail();
    if (hotId) applyHotFilter(hotId);
    ui.expandedPosts.add(String(postId));
    ui.highlightPost = String(postId);
    renderAll();
  });

  elements.searchInput.addEventListener("input", (event) => {
    ui.query = event.target.value;
    renderSuggestions();
    renderFeed();
  });

  elements.searchInput.addEventListener("focus", () => {
    if (ui.query.trim()) renderSuggestions();
  });

  elements.searchInput.addEventListener("blur", () => {
    window.setTimeout(hideSuggestions, 160);
  });

  elements.searchInput.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (elements.searchSuggestions.hidden) return;
      event.preventDefault();
      moveSuggestion(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Enter" && !elements.searchSuggestions.hidden) {
      const active = elements.searchSuggestions.querySelector(".search-suggestion.is-active");
      if (active) {
        event.preventDefault();
        chooseSuggestion(active.dataset.suggestType, active.dataset.suggestId);
      }
      return;
    }
    if (event.key === "Escape" && !elements.searchSuggestions.hidden) {
      event.preventDefault();
      hideSuggestions();
    }
  });

  elements.searchSuggestions.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  elements.searchSuggestions.addEventListener("click", (event) => {
    const button = event.target.closest("[data-suggest-id]");
    if (!button) return;
    chooseSuggestion(button.dataset.suggestType, button.dataset.suggestId);
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
      event.preventDefault();
      elements.searchInput.focus();
    }
    if (event.key === "Escape" && elements.hotDetailDialog.open) {
      closeHotDetail();
      return;
    }
    if (event.key === "Escape" && elements.hotDetailDialog.hasAttribute("open")) {
      closeHotDetail();
      return;
    }
    if (event.key === "Escape" && elements.contractDialog.open) {
      closeContractDialog();
      return;
    }
    if (event.key === "Escape" && elements.dataDialog.open) {
      closeDataDialog();
      return;
    }
    if (event.key === "Escape" && !elements.notificationPanel.hidden) {
      setNotificationPanel(false);
      return;
    }
    if (event.key === "Escape" && ui.demoActive) {
      exitDemoMode();
      return;
    }
    if (event.key === "Escape" && !elements.searchSuggestions.hidden) {
      hideSuggestions();
      return;
    }
    if (event.key === "Escape" && document.activeElement === elements.searchInput) {
      ui.query = "";
      elements.searchInput.value = "";
      elements.searchInput.blur();
      renderFeed();
    }
  });

  elements.runButton.addEventListener("click", startAutoRun);
  elements.stepButton.addEventListener("click", () => runStep());
  elements.retryButton.addEventListener("click", () => runStep());
  elements.mobileRunButton.addEventListener("click", () => {
    elements.agentPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(startAutoRun, 420);
  });
  elements.scrollAgentButton.addEventListener("click", () => {
    elements.agentPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  elements.recognizeNowButton.addEventListener("click", async () => {
    elements.recognitionQueue.scrollIntoView({ behavior: "smooth", block: "center" });
    await runStep();
  });
  elements.resetButton.addEventListener("click", resetDemo);
  elements.emptyResetButton.addEventListener("click", resetDemo);
  elements.openContractButton.addEventListener("click", openContractDialog);
  elements.openContractButtonSecondary.addEventListener("click", openContractDialog);
  elements.closeContractButton.addEventListener("click", closeContractDialog);
  elements.contractDialog.addEventListener("click", (event) => {
    if (event.target === elements.contractDialog) {
      closeContractDialog();
    }
  });

  elements.notificationButton.addEventListener("click", toggleNotificationPanel);
  elements.notificationCloseButton.addEventListener("click", () =>
    setNotificationPanel(false)
  );
  elements.notificationList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-notification-index]");
    if (!button) return;
    const item = lastNotificationItems[Number(button.dataset.notificationIndex)];
    setNotificationPanel(false);
    if (!item) return;
    if (item.type === "mention") {
      setRoute("#/mentions");
    } else {
      setRoute(`#/post/${encodeURIComponent(item.postId)}`);
    }
  });
  document.addEventListener("click", (event) => {
    if (elements.notificationPanel.hidden) return;
    if (
      !event.target.closest("#notificationPanel") &&
      !event.target.closest("#notificationButton")
    ) {
      setNotificationPanel(false);
    }
  });

  elements.themeToggle.addEventListener("click", toggleTheme);

  elements.dataButton.addEventListener("click", openDataDialog);
  elements.closeDataDialogButton.addEventListener("click", closeDataDialog);
  elements.dataDialog.addEventListener("click", (event) => {
    if (event.target === elements.dataDialog) closeDataDialog();
  });
  elements.exportDataButton.addEventListener("click", exportDemoState);
  elements.importDataButton.addEventListener("click", () =>
    elements.importDataInput.click()
  );
  elements.importDataInput.addEventListener("change", () => {
    const file = elements.importDataInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importDemoState(String(reader.result));
      } catch (error) {
        showToast(`导入失败：${error.message}`);
      } finally {
        elements.importDataInput.value = "";
      }
    };
    reader.onerror = () => {
      showToast("导入失败：无法读取文件");
      elements.importDataInput.value = "";
    };
    reader.readAsText(file);
  });

  elements.demoModeButton.addEventListener("click", () => {
    if (ui.demoActive) {
      exitDemoMode();
    } else {
      startDemoMode();
    }
  });
  elements.demoExitButton.addEventListener("click", exitDemoMode);
  elements.demoNextButton.addEventListener("click", nextDemoStep);
  elements.demoPrevButton.addEventListener("click", prevDemoStep);
}

async function initialize() {
  try {
    initTheme();
    const response = await apiFetch("/api/bootstrap");
    if (!response.ok) throw new Error("无法读取演示数据");
    const bootstrap = await response.json();
    bootstrapData = bootstrap;
    ui.adapter = bootstrap.adapter;
    elements.adapterChip.textContent =
      bootstrap.mode === "demo" ? "演示适配器" : bootstrap.mode;
    initializeState(bootstrap);
    await loadSharedState();
    bindEvents();
    history.replaceState(null, "", location.hash || "#/");
    lastAppliedRoute = null;
    applyRoute(true);
    connectSharedStream();
    window.setInterval(() => {
      if (!document.hidden && !ui.busy) refreshHotSearches();
    }, HOT_REFRESH_MS);
    window.setInterval(syncPoll, SHARED_POLL_MS);
  } catch (error) {
    elements.feedList.innerHTML = `
      <div class="empty-state">
        <h2>演示平台没有启动成功</h2>
        <p>${escapeHtml(error.message)}</p>
      </div>
    `;
  }
}

initialize();
