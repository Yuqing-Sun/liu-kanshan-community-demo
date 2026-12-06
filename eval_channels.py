"""刘看山 Agent 离线三渠道冒烟评测。

只使用手写快照 + mock generate，不联网、不需要 OPENAI_API_KEY，
也不写任何临时文件，可以在 CI / 沙箱里重复运行。

用法：
    python eval_channels.py --check

覆盖：
    - @我的 mention 优先于普通回复，context 带 mention: true 与 hot_searches
    - 用户回复刘看山、热榜评论、推荐流评论的渠道与顺序
    - 热榜评论按 hotRank 升序；hot_searches 最多 8 条
    - manual（用户新内容）最高优先
    - p4 式 skip（模型返回空正文）
    - candidate_order=comments-first 的渠道顺序
    - 非法 hotSearches 抛带路径 ValueError
"""

import argparse
import copy
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import agent_demo  # noqa: E402

SKIP = {"action": "skip", "post_id": None, "reply_to_id": None, "text": ""}
_UNSET = object()


def _expect(condition, message):
    if not condition:
        raise AssertionError(message)


def _compact(exc):
    return " ".join(str(exc).split())[:240]


def _run(snapshot, texts, order="replies-first"):
    """先校验快照，再用按顺序返回 texts 的 mock generate 跑一轮。"""
    original = copy.deepcopy(snapshot)
    agent_demo.validate_snapshot(snapshot)
    calls = []

    def generate(messages):
        _expect(isinstance(messages, list) and len(messages) == 2,
                "messages 必须是两条消息")
        _expect([message.get("role") for message in messages] == ["system", "user"],
                "messages 角色必须是 system + user")
        index = len(calls)
        _expect(index < len(texts), f"模型调用次数超过预期（第 {index + 1} 次）")
        calls.append(json.loads(messages[-1]["content"]))
        return json.dumps({"text": texts[index]}, ensure_ascii=False)

    draft = agent_demo.run_once(snapshot, generate, candidate_order=order)
    _expect(snapshot == original, "run_once 不应修改输入快照")
    return draft, calls


def _check_call(call, *, action, channel, post_id, reply_to_id=None,
                mention=False, hot_rank=_UNSET, hot_searches=_UNSET):
    """检查一次模型调用看到的候选上下文。"""
    source = call.get("source") or {}
    _expect(call.get("action") == action,
            f"action={call.get('action')}，期望 {action}")
    _expect(source.get("channel") == channel,
            f"source.channel={source.get('channel')}，期望 {channel}")
    _expect(call.get("post", {}).get("id") == post_id,
            f"post.id={call.get('post', {}).get('id')}，期望 {post_id}")
    target = call.get("target")
    actual_reply = target.get("id") if isinstance(target, dict) else None
    _expect(actual_reply == reply_to_id,
            f"target={actual_reply}，期望 {reply_to_id}")
    if mention:
        _expect(call.get("mention") is True, "mention 候选应带 mention: true")
    else:
        _expect("mention" not in call, "非 mention 候选不应出现 mention 字段")
    if hot_rank is not _UNSET:
        _expect(source.get("hotRank") == hot_rank,
                f"source.hotRank={source.get('hotRank')}，期望 {hot_rank}")
    if hot_searches is not _UNSET:
        if hot_searches is None:
            _expect("hot_searches" not in call,
                    "快照没有 hotSearches 时 context 不应出现 hot_searches")
        else:
            value = call.get("hot_searches")
            _expect(isinstance(value, list) and len(value) == hot_searches,
                    "hot_searches 条数="
                    + (str(len(value)) if isinstance(value, list) else repr(value))
                    + f"，期望 {hot_searches}")


def case_mention_priority():
    """mention 候选排在普通回复之前，并带 mention / hot_searches 上下文。"""
    snapshot = {
        "posts": [
            {"id": "p-feed", "comments": []},
            {"id": "p-hot", "hotRank": 1, "topicId": "t-ai", "comments": [
                {"id": "p-hot-c1", "parent_id": "root", "text": "所以你是怎么看出来的？"},
                {"id": "p-hot-c9", "text": "@刘看山 你怎么看？", "mentionsAgent": True},
            ]},
        ],
        "history": [{"action": "comment", "post_id": "p-hot",
                     "comment_id": "root", "text": "看山先说一句。"}],
        "hotSearches": [{
            "id": "hot-ai", "rank": 1, "title": "AI 替你回复朋友圈你会用吗",
            "topicId": "t-ai", "heat": 392000, "tag": "沸", "postIds": ["p-hot"],
        }],
    }
    draft, calls = _run(snapshot, ["", "接住这段追问。"])
    _expect(len(calls) == 2, f"模型调用次数={len(calls)}，期望 2")
    _check_call(calls[0], action="reply", channel="mention", post_id="p-hot",
                reply_to_id="p-hot-c9", mention=True, hot_rank=1, hot_searches=1)
    _expect(set(calls[0]["hot_searches"][0]) ==
            {"rank", "title", "topicId", "tag", "heat"},
            "hot_searches 每条应包含 rank/title/topicId/tag/heat")
    _expect(calls[0]["hot_searches"][0]["rank"] == 1, "hot_searches 首条 rank 应为 1")
    _check_call(calls[1], action="reply", channel="hot", post_id="p-hot",
                reply_to_id="p-hot-c1", hot_rank=1, hot_searches=1)
    _expect(draft == {"action": "reply", "post_id": "p-hot",
                      "reply_to_id": "p-hot-c1", "text": "接住这段追问。"},
            f"draft 不符合契约：{draft}")
    return "mention 优先，未 mention 候选无 mention 字段"


def case_reply_hot_feed_channel():
    """用户回复刘看山 → 热榜评论 → 推荐流评论；无 hotSearches 时字段缺席。"""
    snapshot = {
        "posts": [
            {"id": "p2", "hotRank": 4, "comments": [
                {"id": "liu-p2-1", "text": "城市里的治愈感常常不在景点。",
                 "author": "刘看山", "isAgent": True},
                {"id": "p2-c3", "parent_id": "liu-p2-1",
                 "text": "所以你不是在城市里冲浪，是在绕路？"},
            ]},
            {"id": "p5", "hotRank": 3, "comments": []},
            {"id": "p9", "comments": []},
        ],
        "history": [{"action": "comment", "post_id": "p2",
                     "comment_id": "liu-p2-1", "text": "城市里的治愈感常常不在景点。"}],
    }
    draft, calls = _run(snapshot, ["", "", ""])
    _expect(len(calls) == 3, f"模型调用次数={len(calls)}，期望 3")
    _check_call(calls[0], action="reply", channel="hot", post_id="p2",
                reply_to_id="p2-c3", hot_rank=4, hot_searches=None)
    _check_call(calls[1], action="comment", channel="hot", post_id="p5",
                hot_rank=3, hot_searches=None)
    _check_call(calls[2], action="comment", channel="feed", post_id="p9",
                hot_rank=None, hot_searches=None)
    _expect(draft == SKIP, f"全空正文应返回 skip，实际 {draft}")
    return "reply(hot) → hot → feed，均无 hot_searches"


def case_hot_rank_and_searches_cap():
    """热榜评论按 hotRank 升序；hot_searches 最多 8 条。"""
    hot_searches = [{
        "id": f"hot-{rank}", "rank": rank, "title": f"热搜话题 {rank}",
        "topicId": f"t-{rank}", "heat": 10000 * rank, "tag": "热", "postIds": [],
    } for rank in range(1, 11)]
    snapshot = {
        "posts": [
            {"id": "p8", "hotRank": 8, "comments": []},
            {"id": "p1", "hotRank": 1, "comments": []},
            {"id": "p4", "hotRank": 2, "comments": []},
            {"id": "p9", "comments": []},
        ],
        "history": [],
        "hotSearches": hot_searches,
    }
    draft, calls = _run(snapshot, ["", "", "", ""])
    _expect(len(calls) == 4, f"模型调用次数={len(calls)}，期望 4")
    expected = [("p1", "hot", 1), ("p4", "hot", 2), ("p8", "hot", 8), ("p9", "feed", None)]
    for call, (post_id, channel, hot_rank) in zip(calls, expected):
        _check_call(call, action="comment", channel=channel, post_id=post_id,
                    hot_rank=hot_rank, hot_searches=8)
    ranks = [row["rank"] for row in calls[0]["hot_searches"]]
    _expect(ranks == list(range(1, 9)), f"hot_searches 应取前 8 名，实际 {ranks}")
    _expect(draft == SKIP, f"全空正文应返回 skip，实际 {draft}")
    return "hotRank 1→2→8→feed，hot_searches 截断为 8 条"


def case_manual_first():
    """manual 候选（用户新帖）优先于 mention/热榜/推荐流。"""
    snapshot = {
        "posts": [
            {"id": "p1", "hotRank": 1, "comments": [
                {"id": "p1-c9", "text": "@刘看山 在吗", "mentionsAgent": True},
            ]},
            {"id": "p9", "comments": []},
            {"id": "p-manual", "source": "manual", "title": "用户刚发的帖子", "comments": []},
        ],
        "history": [],
    }
    draft, calls = _run(snapshot, ["", "", "", ""])
    _expect(len(calls) == 4, f"模型调用次数={len(calls)}，期望 4")
    _check_call(calls[0], action="comment", channel="manual", post_id="p-manual",
                hot_searches=None)
    _check_call(calls[1], action="reply", channel="mention", post_id="p1",
                reply_to_id="p1-c9", mention=True, hot_rank=1, hot_searches=None)
    _check_call(calls[2], action="comment", channel="hot", post_id="p1",
                hot_rank=1, hot_searches=None)
    _check_call(calls[3], action="comment", channel="feed", post_id="p9",
                hot_rank=None, hot_searches=None)
    _expect(draft == SKIP, f"全空正文应返回 skip，实际 {draft}")
    return "manual → mention → hot → feed"


def case_p4_style_skip():
    """p4 式 skip：模型返回空正文时整轮 skip，但 context 仍标出来源。"""
    snapshot = {
        "posts": [{
            "id": "p4", "hotRank": 2, "comments": [],
            "signal": "热搜里的讨论已经形成完整观点接龙，刘看山没有需要补充的新角度，选择跳过。",
        }],
        "history": [],
        "hotSearches": [{
            "id": "hot-ai-reply", "rank": 2, "title": "AI 替你回复朋友圈你会用吗",
            "topicId": "t-ai", "heat": 392000, "tag": "沸", "postIds": ["p4"],
        }],
    }
    draft, calls = _run(snapshot, [""])
    _expect(len(calls) == 1, f"模型调用次数={len(calls)}，期望 1")
    _check_call(calls[0], action="comment", channel="hot", post_id="p4",
                hot_rank=2, hot_searches=1)
    _expect(draft == SKIP, f"p4 式 skip 应返回 skip，实际 {draft}")
    return "hot #2 候选空正文 → skip"


def case_comments_first_order():
    """comments-first：manual → hot → feed → mention → 其他 reply。"""
    snapshot = {
        "posts": [
            {"id": "p-feed", "comments": []},
            {"id": "p-hot", "hotRank": 3, "comments": [
                {"id": "p-hot-c1", "parent_id": "root", "text": "追问一句"},
                {"id": "p-hot-c9", "text": "@刘看山 在吗"},
            ]},
            {"id": "p-hot2", "hotRank": 2, "comments": []},
            {"id": "p-manual", "source": "manual", "comments": []},
        ],
        "history": [{"action": "comment", "post_id": "p-hot",
                     "comment_id": "root", "text": "先评一句"}],
        "hotSearches": [{
            "id": "hot-night", "rank": 3, "title": "深夜 emo 的成年人都在做什么",
            "topicId": "t-night", "heat": 123000, "tag": "新", "postIds": ["p-hot"],
        }],
    }
    draft, calls = _run(snapshot, ["", "", "", "", ""], order="comments-first")
    _expect(len(calls) == 5, f"模型调用次数={len(calls)}，期望 5")
    expected = [
        ("comment", "manual", "p-manual", None, False, 1),
        ("comment", "hot", "p-hot2", None, False, 1),
        ("comment", "feed", "p-feed", None, False, 1),
        ("reply", "mention", "p-hot", "p-hot-c9", True, 1),
        ("reply", "hot", "p-hot", "p-hot-c1", False, 1),
    ]
    for call, (action, channel, post_id, reply_to_id, mention, hot_count) in zip(calls, expected):
        _check_call(call, action=action, channel=channel, post_id=post_id,
                    reply_to_id=reply_to_id, mention=mention, hot_searches=hot_count)
    _expect(draft == SKIP, f"全空正文应返回 skip，实际 {draft}")
    return "manual → hot → feed → mention → reply(hot)"


def check_invalid_hot_searches():
    """非法 hotSearches 在 validate 阶段抛带路径的 ValueError。"""
    invalid_cases = (
        "not-a-list",
        [{"id": "hot", "title": "缺 rank"}],
        [{"id": "hot", "rank": 1}],
        [{"id": "", "rank": 1, "title": "空 ID"}],
        [{"id": "hot", "rank": 1, "title": "postIds 类型错", "postIds": "p1"}],
    )

    def fail_generate(_):
        raise AssertionError("非法 hotSearches 不应调用模型")

    for invalid in invalid_cases:
        snapshot = {"posts": [], "history": [], "hotSearches": invalid}
        try:
            agent_demo.run_once(snapshot, fail_generate)
        except ValueError as exc:
            _expect("$.hotSearches" in str(exc), f"错误信息缺少 JSON 路径：{exc}")
        else:
            raise AssertionError(f"非法 hotSearches 未抛 ValueError：{invalid!r}")
    return f"{len(invalid_cases)} 种非法结构均带路径报错"


CHECKS = (
    ("mention 优先", case_mention_priority),
    ("回复/热榜/推荐流", case_reply_hot_feed_channel),
    ("热榜排序与热搜上限", case_hot_rank_and_searches_cap),
    ("manual 最高优先", case_manual_first),
    ("p4 式 skip", case_p4_style_skip),
    ("comments-first 顺序", case_comments_first_order),
    ("非法 hotSearches", check_invalid_hot_searches),
)


def main():
    parser = argparse.ArgumentParser(description="刘看山 Agent 离线三渠道冒烟评测")
    parser.add_argument("--check", action="store_true", help="运行离线冒烟检查")
    args = parser.parse_args()
    if not args.check:
        parser.error("需要 --check")

    print("离线三渠道冒烟（mock generate；无网络、无 Key、不写临时文件）")
    failures = []
    for name, check in CHECKS:
        try:
            detail = check()
        except (AssertionError, ValueError, KeyError, TypeError) as exc:
            failures.append(name)
            print(f"FAIL {name}  [{_compact(exc)}]")
        else:
            print(f"PASS {name}  [{detail}]")

    total = len(CHECKS)
    print()
    print(f"channels checks: {total - len(failures)}/{total} PASS")
    if failures:
        print("FAILURES:", ", ".join(failures))
        return 1
    print("离线三渠道冒烟通过")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
