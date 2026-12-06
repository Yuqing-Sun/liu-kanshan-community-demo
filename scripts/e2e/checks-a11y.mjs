/**
 * 可访问性（a11y）检查（全页收紧版）：
 * - 图片 alt；
 * - 按钮可访问名称（文本/aria-label/title）；
 * - 全页可见 input / textarea 必须有 label、aria-label 或指向存在元素的 aria-labelledby
 *   （不接受 placeholder 兜底，包含 #feedList 信息流内联“回复刘看山 / 新评论”表单）；
 * - 页面无重复 id；
 * - 所有 dialog 必须有 aria-labelledby 或 aria-label，且 aria-labelledby 指向的标题元素存在
 *   （覆盖 #contractDialog / #hotDetailDialog / #dataDialog）；
 * - 通知按钮 aria-expanded 随面板展开/收起切换。
 *
 * 检查前会先回到推荐流、收起所有已展开讨论，再展开 p2（其预览里含刘看山评论），
 * 使“新评论表单”和“回复刘看山表单”都出现在 DOM 中，从而被全页严格断言覆盖。
 */

/** 让信息流内联表单（新评论 + 回复刘看山）稳定出现，供全页表单断言检查。 */
async function prepareInlineForms(ctx) {
  await ctx.run(() => {
    location.hash = "#/";
  });
  await ctx.poll(
    () => ({
      hash: location.hash,
      cards: document.querySelectorAll("#feedList [data-post-card]").length
    }),
    [],
    (state) => state.hash === "#/" && state.cards === 10,
    { timeout: 5000, interval: 150, label: "回到推荐流 #/" }
  );
  // 先收起所有已展开讨论，避免检查时展开状态不确定。
  await ctx.run(() => {
    let guard = 0;
    while (guard < 40) {
      const toggle = document.querySelector("#feedList .post-card.is-expanded [data-expand-post]");
      if (!toggle) break;
      toggle.click();
      guard += 1;
    }
    return guard;
  });
  // 再展开 p2：p2 的预览评论里有刘看山评论，因此回复表单与新评论表单都会渲染。
  await ctx.run(() => {
    const card = document.querySelector('#feedList [data-post-card="p2"]');
    const toggle = card?.querySelector("[data-expand-post]");
    if (toggle) toggle.click();
  });
  try {
    await ctx.poll(
      () => ({
        commentForms: document.querySelectorAll("#feedList .new-comment-form textarea").length,
        replyForms: document.querySelectorAll("#feedList .reply-form textarea").length
      }),
      [],
      (state) => state.commentForms >= 1 && state.replyForms >= 1,
      { timeout: 5000, interval: 100, label: "信息流内联表单出现" }
    );
  } catch (error) {
    console.log(`  等待信息流内联表单出现超时：${error.message}`);
  }
  await ctx.sleep(150);
}

function pageA11ySnapshot() {
  const images = [...document.querySelectorAll("img")];
  const imagesMissingAlt = images
    .filter((image) => !image.hasAttribute("alt"))
    .map((image) => image.getAttribute("src") || image.id || "(匿名 img)");

  const buttons = [...document.querySelectorAll("button")];
  const buttonsMissingName = buttons
    .filter((button) => {
      const name =
        (button.getAttribute("aria-label") || "").trim() ||
        (button.getAttribute("title") || "").trim() ||
        (button.textContent || "").trim();
      return name.length === 0;
    })
    .map((button) => button.id || button.className || "(匿名 button)");

  const isVisible = (element) =>
    element.getClientRects().length > 0 && !element.hidden && element.type !== "hidden";

  const accessibleNameOf = (field) => {
    const id = field.id;
    const labelFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrappedLabel = field.closest("label");
    const ariaLabel = (field.getAttribute("aria-label") || "").trim();
    const labelledBy = (field.getAttribute("aria-labelledby") || "")
      .split(/\s+/)
      .filter(Boolean)
      .map((refId) => document.getElementById(refId))
      .map((node) => (node?.textContent || "").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
    if (wrappedLabel) return (wrappedLabel.textContent || "").trim() || "wrapped-label";
    if (labelFor) return (labelFor.textContent || "").trim() || "label-for";
    if (ariaLabel) return ariaLabel;
    if (labelledBy) return labelledBy;
    return "";
  };

  const visibleInputs = [...document.querySelectorAll("input")].filter(isVisible);
  const visibleTextareas = [...document.querySelectorAll("textarea")].filter(isVisible);
  const inputsMissingName = visibleInputs
    .filter((input) => !accessibleNameOf(input))
    .map((input) => input.id || input.name || "(匿名 input)");
  const textareasMissingName = visibleTextareas
    .filter((textarea) => !accessibleNameOf(textarea))
    .map((textarea) => textarea.id || textarea.name || "(匿名 textarea)");
  // 信息流内联表单（新评论 / 回复刘看山）的可访问名称，单独做显式断言。
  const replyTextarea = document.querySelector('#feedList .reply-form textarea[name="reply"]');
  const commentTextarea = document.querySelector(
    '#feedList .new-comment-form textarea[name="comment"]'
  );

  const seenIds = new Map();
  const duplicateIds = [];
  for (const node of document.querySelectorAll("[id]")) {
    const id = node.id;
    const count = (seenIds.get(id) ?? 0) + 1;
    seenIds.set(id, count);
    if (count === 2) duplicateIds.push(id);
  }

  const dialogs = [...document.querySelectorAll("dialog")].map((dialog) => {
    const labelledBy = (dialog.getAttribute("aria-labelledby") || "").trim();
    const labelIds = labelledBy.split(/\s+/).filter(Boolean);
    const ariaLabel = (dialog.getAttribute("aria-label") || "").trim();
    return {
      id: dialog.id,
      labelledBy,
      ariaLabel,
      labelIds,
      labelExists:
        labelIds.length > 0 &&
        labelIds.every((refId) => Boolean(document.getElementById(refId))),
      hasLabel: labelIds.length > 0 || Boolean(ariaLabel)
    };
  });

  return {
    imageTotal: images.length,
    imagesMissingAlt,
    buttonTotal: buttons.length,
    buttonsMissingName,
    visibleInputTotal: visibleInputs.length,
    visibleTextareaTotal: visibleTextareas.length,
    inputsMissingName,
    textareasMissingName,
    replyTextarea: replyTextarea
      ? {
          visible: isVisible(replyTextarea),
          ariaLabel: (replyTextarea.getAttribute("aria-label") || "").trim(),
          accessibleName: accessibleNameOf(replyTextarea)
        }
      : null,
    commentTextarea: commentTextarea
      ? {
          visible: isVisible(commentTextarea),
          ariaLabel: (commentTextarea.getAttribute("aria-label") || "").trim(),
          accessibleName: accessibleNameOf(commentTextarea)
        }
      : null,
    idTotal: seenIds.size,
    duplicateIds,
    dialogs
  };
}

export async function run(ctx) {
  console.log("\n-- A11y 可访问性检查 --");
  await prepareInlineForms(ctx);
  const snapshot = await ctx.run(pageA11ySnapshot);

  ctx.check(
    "可访问性：所有 <img> 都有 alt 属性",
    snapshot.imageTotal > 0 && snapshot.imagesMissingAlt.length === 0,
    `${snapshot.imageTotal} 张图片，缺 alt：${snapshot.imagesMissingAlt.join(",") || "无"}`
  );

  ctx.check(
    "可访问性：所有按钮都有可访问名称（文本/aria-label/title）",
    snapshot.buttonTotal > 0 && snapshot.buttonsMissingName.length === 0,
    `${snapshot.buttonTotal} 个按钮，缺名称：${snapshot.buttonsMissingName.join(",") || "无"}`
  );

  ctx.check(
    "可访问性：全页可见 input 均有 label / aria-label / aria-labelledby（不接受 placeholder 兜底）",
    snapshot.visibleInputTotal > 0 && snapshot.inputsMissingName.length === 0,
    `${snapshot.visibleInputTotal} 个可见 input，缺可读名称：${snapshot.inputsMissingName.join(",") || "无"}`
  );

  ctx.check(
    "可访问性：全页可见 textarea 均有 label / aria-label / aria-labelledby（不接受 placeholder 兜底，含信息流内联表单）",
    snapshot.visibleTextareaTotal >= 3 && snapshot.textareasMissingName.length === 0,
    `${snapshot.visibleTextareaTotal} 个可见 textarea，缺可读名称：${snapshot.textareasMissingName.join(",") || "无"}`
  );

  ctx.check(
    "可访问性：信息流内联「回复刘看山」textarea 可见且 aria-label=「回复刘看山的评论」",
    Boolean(snapshot.replyTextarea) &&
      snapshot.replyTextarea.visible &&
      snapshot.replyTextarea.ariaLabel === "回复刘看山的评论",
    snapshot.replyTextarea
      ? `可见=${snapshot.replyTextarea.visible}，aria-label=“${snapshot.replyTextarea.ariaLabel}”，可读名称=“${snapshot.replyTextarea.accessibleName}”`
      : "未找到 .reply-form textarea"
  );

  ctx.check(
    "可访问性：信息流内联「新评论」textarea 可见且 aria-label=「以用户身份写下评论」",
    Boolean(snapshot.commentTextarea) &&
      snapshot.commentTextarea.visible &&
      snapshot.commentTextarea.ariaLabel === "以用户身份写下评论",
    snapshot.commentTextarea
      ? `可见=${snapshot.commentTextarea.visible}，aria-label=“${snapshot.commentTextarea.ariaLabel}”，可读名称=“${snapshot.commentTextarea.accessibleName}”`
      : "未找到 .new-comment-form textarea"
  );

  ctx.check(
    "可访问性：页面无重复 id",
    snapshot.duplicateIds.length === 0,
    `${snapshot.idTotal} 个 id，重复：${snapshot.duplicateIds.join(",") || "无"}`
  );

  const coreDialogIds = ["contractDialog", "hotDetailDialog", "dataDialog"];
  const dialogsMissingLabel = snapshot.dialogs
    .filter((dialog) => !dialog.hasLabel)
    .map((dialog) => dialog.id || "(匿名 dialog)");
  const coreDialogsMissing = coreDialogIds.filter((id) => {
    const dialog = snapshot.dialogs.find((item) => item.id === id);
    return !dialog || !dialog.hasLabel;
  });
  ctx.check(
    "可访问性：所有 dialog 都有 aria-labelledby 或 aria-label",
    snapshot.dialogs.length > 0 &&
      dialogsMissingLabel.length === 0 &&
      coreDialogsMissing.length === 0,
    `${snapshot.dialogs.length} 个弹窗，缺 label：${dialogsMissingLabel.join(",") || "无"}；缺少核心弹窗：${coreDialogsMissing.join(",") || "无"}`
  );

  const brokenDialogRefs = snapshot.dialogs
    .filter((dialog) => dialog.labelledBy && !dialog.labelExists)
    .map((dialog) => `${dialog.id || "?"}→${dialog.labelledBy}`);
  const missingCoreRefs = coreDialogIds
    .map((id) => snapshot.dialogs.find((dialog) => dialog.id === id))
    .filter((dialog) => Boolean(dialog?.labelledBy) && !dialog.labelExists)
    .map((dialog) => `${dialog.id}→${dialog.labelledBy}`);
  ctx.check(
    "可访问性：dialog 的 aria-labelledby 均指向存在的标题元素",
    brokenDialogRefs.length === 0 && missingCoreRefs.length === 0,
    `引用异常：${[...brokenDialogRefs, ...missingCoreRefs].join(",") || "无"}`
  );

  // 通知按钮 aria-expanded 切换：展开为 true、收起为 false。
  const readNotificationState = () => ({
    expanded: document.querySelector("#notificationButton")?.getAttribute("aria-expanded"),
    panelHidden: document.querySelector("#notificationPanel")?.hidden ?? true
  });
  await ctx.run(() => document.querySelector("#notificationButton").click());
  let opened = null;
  try {
    opened = await ctx.poll(
      readNotificationState,
      [],
      (state) => state.expanded === "true" && state.panelHidden === false,
      { timeout: 3000, interval: 80, label: "通知面板展开" }
    );
  } catch (error) {
    console.log(`  等待通知面板展开超时：${error.message}`);
    opened = await ctx.run(readNotificationState);
  }
  await ctx.run(() => document.querySelector("#notificationCloseButton").click());
  let closed = null;
  try {
    closed = await ctx.poll(
      readNotificationState,
      [],
      (state) => state.expanded === "false" && state.panelHidden === true,
      { timeout: 3000, interval: 80, label: "通知面板收起" }
    );
  } catch (error) {
    console.log(`  等待通知面板收起超时：${error.message}`);
    closed = await ctx.run(readNotificationState);
  }
  ctx.check(
    "可访问性：#notificationButton 的 aria-expanded 随面板展开/收起切换",
    opened?.expanded === "true" && closed?.expanded === "false" && closed?.panelHidden === true,
    `展开 aria-expanded=${opened?.expanded}，收起 aria-expanded=${closed?.expanded}`
  );
}
