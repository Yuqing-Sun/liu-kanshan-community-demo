"""对 agent_demo.py 做端到端 CLI 验证；交付包与工作区都保留此脚本。"""

import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEMO = HERE / "agent_demo.py"
failures = []


def run(*args, stdin=None, env_extra=None):
    env = dict(os.environ, PYTHONIOENCODING="utf-8")
    env.pop("OPENAI_API_KEY", None)
    if env_extra:
        env.update(env_extra)
    return subprocess.run(
        [sys.executable, str(DEMO), *args],
        capture_output=True, text=True, encoding="utf-8", env=env, input=stdin,
    )


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        failures.append(name)


# 1. 内置自测
result = run("--self-test")
check("self-test exit 0", result.returncode == 0, result.stderr[-500:])
count = re.search(r"Ran (\d+) tests", result.stderr)
check("self-test reports OK",
      "OK" in result.stderr and count is not None and int(count.group(1)) >= 42,
      result.stderr[-500:])

# 2. 模拟演示
result = run()
check("demo exit 0", result.returncode == 0, result.stderr[-500:])
check("demo passes 3 rounds", "三轮演示通过" in result.stdout, result.stdout[-300:])
result = run("--max-context-chars", "500")
check("demo with context budget",
      result.returncode == 0 and "三轮演示通过" in result.stdout, result.stderr[-300:])
result = run("--max-context-tokens", "300")
check("demo with token budget",
      result.returncode == 0 and "三轮演示通过" in result.stdout, result.stderr[-300:])
result = run("--candidate-order", "comments-first")
check("demo with candidate order",
      result.returncode == 0 and "三轮演示通过" in result.stdout, result.stderr[-300:])

tmp = HERE / ".verify_tmp"
tmp.mkdir(exist_ok=True)
try:

    # 3. 三种 --sample 均可解析且通过 validate_snapshot
    sys.path.insert(0, str(HERE))
    import agent_demo
    for stage in ("comment", "reply", "skip"):
        result = run("--sample", stage)
        check(f"sample {stage} exit 0", result.returncode == 0, result.stderr[-300:])
        try:
            snapshot = json.loads(result.stdout)
            agent_demo.validate_snapshot(snapshot)
            ok = True
        except Exception as exc:  # noqa: BLE001
            ok = False
            snapshot = exc
        check(f"sample {stage} validates", ok, repr(snapshot)[:200])

    # 4. --input 回环
    expectations = {"comment": ("comment", "p1", None), "reply": ("reply", "p1", "c2"), "skip": ("skip", None, None)}
    sample_paths = {}
    for stage, expected in expectations.items():
        sample = json.loads(run("--sample", stage).stdout)
        path = tmp / f"{stage}.json"
        path.write_text(json.dumps(sample, ensure_ascii=False), encoding="utf-8")
        sample_paths[stage] = path
        result = run("--input", str(path))
        try:
            draft = json.loads(result.stdout)
            actual = (draft["action"], draft["post_id"], draft["reply_to_id"])
        except Exception:  # noqa: BLE001
            actual = result.stdout
        check(f"input {stage} -> {expected}", result.returncode == 0 and actual == expected, f"{actual!r} / {result.stderr[-200:]}")

    # 5. 多帖快照：max-calls 与 candidate-offset
    # mock_generate 只对 p1 产出正文，p2 返回空正文，因此 p1 排第一、p2 第二。
    multi = {
        "posts": [{"id": "p1", "comments": []}, {"id": "p2", "comments": []}],
        "history": [],
    }
    multi_path = tmp / "multi.json"
    multi_path.write_text(json.dumps(multi), encoding="utf-8")
    result = run("--input", str(multi_path), "--max-calls", "1")
    check("max-calls 1 processes first candidate", json.loads(result.stdout)["post_id"] == "p1", result.stdout)
    result = run("--input", str(multi_path), "--candidate-offset", "1")
    check("candidate-offset 1 skips p1", json.loads(result.stdout)["action"] == "skip", result.stdout)
    result = run("--input", str(multi_path), "--candidate-offset", "2")
    check("offset past end -> skip", json.loads(result.stdout)["action"] == "skip", result.stdout)

    # 6. 参数校验
    for args, needle in (
        (("--candidate-offset", "1"), "--input"),
        (("--input", str(multi_path), "--max-calls", "0"), "正整数"),
        (("--input", str(multi_path), "--context-items", "0"), "正整数"),
    ):
        result = run(*args)
        check(f"argcheck {' '.join(args)}", result.returncode == 2 and needle in result.stderr, result.stderr[-200:])

    # 7. 非法 JSON、缺字段、BOM
    bad = tmp / "bad.json"
    bad.write_text('{"posts": [,]}', encoding="utf-8")
    result = run("--input", str(bad))
    check("bad json -> exit 1 with line/col", result.returncode == 1 and "第 1 行" in result.stderr, result.stderr)

    missing = tmp / "missing.json"
    missing.write_text('{"posts": []}', encoding="utf-8")
    result = run("--input", str(missing))
    check("missing history -> error", result.returncode == 1 and "缺少字段" in result.stderr, result.stderr)

    bom = tmp / "bom.json"
    bom.write_bytes(b"\xef\xbb\xbf" + json.dumps(multi).encode("utf-8"))
    result = run("--input", str(bom))
    check("utf-8 BOM input works", result.returncode == 0, result.stderr)

    utf16 = tmp / "utf16.json"
    utf16.write_text(json.dumps(multi), encoding="utf-16")
    result = run("--input", str(utf16))
    check("utf-16 input works", result.returncode == 0, result.stderr)

    # 7b. 文本级去重与 ID 类型一致性
    duplicate = {
        "posts": [{"id": "p1", "comments": [
            {"id": "old", "text": "排了二十分钟，赶上了鸡腿的追悼会。"},
        ]}],
        "history": [],
    }
    duplicate_path = tmp / "duplicate.json"
    duplicate_path.write_text(json.dumps(duplicate, ensure_ascii=False), encoding="utf-8")
    result = run("--input", str(duplicate_path))
    draft = json.loads(result.stdout)
    check("duplicate text -> skip",
          result.returncode == 0 and draft["action"] == "skip", result.stdout)

    mixed = {
        "posts": [{"id": 1, "comments": []}],
        "history": [{"action": "comment", "post_id": "1", "comment_id": "c1"}],
    }
    mixed_path = tmp / "mixed.json"
    mixed_path.write_text(json.dumps(mixed), encoding="utf-8")
    result = run("--input", str(mixed_path))
    check("mixed ID types -> error",
          result.returncode == 1 and "ID 类型不一致" in result.stderr, result.stderr)

    # 7c. --validate 只校验快照
    result = run("--validate", str(sample_paths["comment"]))
    check("validate valid snapshot",
          result.returncode == 0 and "快照校验通过" in result.stdout, result.stderr)
    result = run("--validate", str(sample_paths["comment"]), "--live")
    check("validate skips model setup", result.returncode == 0, result.stderr)
    result = run("--validate", str(missing))
    check("validate missing field -> error",
          result.returncode == 1 and "缺少字段" in result.stderr, result.stderr)
    result = run("--validate", str(mixed_path))
    check("validate mixed ID -> error",
          result.returncode == 1 and "ID 类型不一致" in result.stderr, result.stderr)
    result = run("--validate", str(sample_paths["comment"]),
                 "--record", str(tmp / "nope.jsonl"))
    check("validate with record -> validation", result.returncode == 2, result.stderr)

    # 7c2. 三渠道快照：hotSearches + mention 评论
    hot_snapshot = {
        "posts": [{
            "id": "p1",
            "title": "下班后学木工为什么让人上头",
            "body": "刨花被年轻人当成解压神器。",
            "hotRank": 1,
            "topicId": "t-handwork",
            "comments": [
                {"id": "p1-c1", "text": "因为木头不会突然给你发一句在吗。"},
                {"id": "p1-c9", "text": "@刘看山 你觉得呢？", "mentionsAgent": True},
            ],
        }],
        "history": [],
        "hotSearches": [{
            "id": "hot-wood", "rank": 1, "title": "下班后学木工为什么让人上头",
            "topicId": "t-handwork", "heat": 486000, "tag": "沸", "postIds": ["p1"],
        }],
    }
    hot_path = tmp / "hot_snapshot.json"
    hot_path.write_text(json.dumps(hot_snapshot, ensure_ascii=False), encoding="utf-8")
    result = run("--validate", str(hot_path))
    check("validate hotSearches snapshot",
          result.returncode == 0 and "快照校验通过" in result.stdout, result.stderr)
    result = run("--input", str(hot_path))
    try:
        draft = json.loads(result.stdout)
        mention_ok = (draft["action"] == "reply" and draft["post_id"] == "p1"
                      and draft["reply_to_id"] == "p1-c9")
    except (ValueError, KeyError, TypeError):
        mention_ok = False
    check("hot snapshot replies to mention comment",
          result.returncode == 0 and mention_ok, result.stdout + result.stderr[-300:])

    bad_hot = {"posts": [], "history": [],
               "hotSearches": [{"id": "h1", "title": "缺 rank"}]}
    bad_hot_path = tmp / "bad_hot.json"
    bad_hot_path.write_text(json.dumps(bad_hot, ensure_ascii=False), encoding="utf-8")
    result = run("--validate", str(bad_hot_path))
    check("invalid hotSearches -> path error",
          result.returncode == 1 and "hotSearches" in result.stderr, result.stderr)

    # 7d. 可选文本字段类型校验
    bad_text = {"posts": [{"id": "p1", "comments": [{"id": "c1", "text": 1}]}],
                "history": []}
    bad_text_path = tmp / "bad_text.json"
    bad_text_path.write_text(json.dumps(bad_text), encoding="utf-8")
    result = run("--input", str(bad_text_path))
    check("non-string text -> error",
          result.returncode == 1 and "必须是字符串" in result.stderr, result.stderr)

    # 7d. 候选顺序
    order = {
        "posts": [
            {"id": "p1", "comments": [{"id": "c1", "parent_id": "root"}]},
            {"id": "p2", "comments": []},
        ],
        "history": [{"action": "comment", "post_id": "p1", "comment_id": "root"}],
    }
    order_path = tmp / "order.json"
    order_path.write_text(json.dumps(order), encoding="utf-8")
    result = run("--input", str(order_path), "--max-calls", "1")
    check("default order replies first",
          json.loads(result.stdout)["action"] == "reply", result.stdout)
    result = run("--input", str(order_path), "--max-calls", "1",
                 "--candidate-order", "comments-first")
    check("comments-first picks new post",
          json.loads(result.stdout)["action"] == "skip", result.stdout)
    result = run("--input", str(order_path), "--max-calls", "1",
                 "--candidate-order", "interleave")
    check("interleave picks reply first",
          json.loads(result.stdout)["action"] == "reply", result.stdout)
    result = run("--input", str(order_path), "--max-calls", "1",
                 "--candidate-order", "balanced")
    check("balanced order prefers less active post",
          json.loads(result.stdout)["action"] == "skip", result.stdout)
    result = run("--input", str(order_path), "--candidate-order", "random")
    check("candidate-order validation", result.returncode == 2, result.stderr)

    # 7e. 上下文字符预算
    huge = {
        "posts": [{"id": "p1", "title": "长" * 2000, "body": "长" * 2000,
                   "comments": [{"id": f"c{i}", "text": "长" * 2000}
                                for i in range(20)]}],
        "history": [],
    }
    huge_path = tmp / "huge.json"
    huge_path.write_text(json.dumps(huge, ensure_ascii=False), encoding="utf-8")
    result = run("--input", str(huge_path), "--max-context-chars", "500")
    check("max-context-chars accepts bounded context",
          result.returncode == 0 and json.loads(result.stdout)["post_id"] == "p1",
          result.stdout + result.stderr)
    result = run("--input", str(huge_path), "--max-context-chars", "100")
    check("max-context-chars validation", result.returncode == 2, result.stderr)

    # 7e2. token 预算
    result = run("--input", str(huge_path), "--max-context-tokens", "100")
    check("max-context-tokens accepts bounded context",
          result.returncode == 0 and json.loads(result.stdout)["post_id"] == "p1",
          result.stdout + result.stderr)
    result = run("--input", str(huge_path), "--max-context-tokens", "50")
    check("max-context-tokens validation", result.returncode == 2, result.stderr)

    # 7e3. 近似去重阈值
    near_duplicate = {
        "posts": [{"id": "p1", "comments": [
            {"id": "old", "text": "排了二十分钟，终于赶上了鸡腿的追悼会。"},
        ]}],
        "history": [],
    }
    near_path = tmp / "near_duplicate.json"
    near_path.write_text(json.dumps(near_duplicate, ensure_ascii=False), encoding="utf-8")
    result = run("--input", str(near_path))
    check("near duplicate -> skip by default",
          result.returncode == 0 and json.loads(result.stdout)["action"] == "skip",
          result.stdout)
    result = run("--input", str(near_path), "--dedupe-threshold", "1.0")
    check("dedupe threshold 1.0 allows near duplicate",
          result.returncode == 0 and json.loads(result.stdout)["action"] == "comment",
          result.stdout)
    result = run("--input", str(near_path), "--dedupe-threshold", "1.5")
    check("dedupe threshold validation", result.returncode == 2, result.stderr)

    # 7e4. 安全模式
    sensitive = {
        "posts": [{"id": "p1", "title": "最近很难受", "body": "有点想死", "comments": []}],
        "history": [],
    }
    sensitive_path = tmp / "sensitive.json"
    sensitive_path.write_text(json.dumps(sensitive, ensure_ascii=False), encoding="utf-8")
    result = run("--input", str(sensitive_path))
    check("safety off still calls model",
          result.returncode == 0 and json.loads(result.stdout)["action"] == "comment",
          result.stdout)
    result = run("--input", str(sensitive_path), "--safety-mode", "sensitive")
    check("safety sensitive -> skip",
          result.returncode == 0 and json.loads(result.stdout)["action"] == "skip",
          result.stdout)
    result = run("--input", str(sensitive_path), "--safety-mode", "always")
    check("safety mode validation", result.returncode == 2, result.stderr)

    # 7f. record / replay
    rec_path = tmp / "responses.jsonl"
    result = run("--input", str(sample_paths["comment"]), "--record", str(rec_path))
    recorded_output = result.stdout
    lines = [line for line in rec_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    record_ok = False
    if len(lines) == 1:
        record = json.loads(lines[0])
        record_ok = (isinstance(record.get("messages"), list)
                     and isinstance(record.get("raw"), str))
    check("record writes one JSONL line",
          result.returncode == 0 and len(lines) == 1 and record_ok,
          result.stderr + recorded_output)
    result = run("--input", str(sample_paths["comment"]), "--replay", str(rec_path))
    check("replay reproduces recorded output",
          result.returncode == 0 and result.stdout == recorded_output,
          result.stdout + result.stderr)
    result = run("--input", str(sample_paths["reply"]), "--replay", str(rec_path))
    check("replay mismatch -> error",
          result.returncode == 1 and "不匹配" in result.stderr, result.stderr)
    result = run("--sample", "comment", "--record", str(rec_path))
    check("record with sample -> validation", result.returncode == 2, result.stderr)
    result = run("--check", "--replay", str(rec_path))
    check("replay with check -> validation", result.returncode == 2, result.stderr)

    demo_rec = tmp / "demo.jsonl"
    result = run("--record", str(demo_rec))
    demo_lines = len([line for line in demo_rec.read_text(encoding="utf-8").splitlines()
                      if line.strip()])
    check("record demo writes 2 lines",
          result.returncode == 0 and "三轮演示通过" in result.stdout and demo_lines == 2,
          result.stderr + result.stdout[-300:])
    result = run("--replay", str(demo_rec))
    check("replay demo passes",
          result.returncode == 0 and "三轮演示通过" in result.stdout,
          result.stderr + result.stdout[-300:])

    bad_replay = tmp / "bad_replay.jsonl"
    bad_replay.write_text("{not json}\n", encoding="utf-8")
    result = run("--input", str(sample_paths["comment"]), "--replay", str(bad_replay))
    check("malformed replay -> error",
          result.returncode == 1 and "第 1 行" in result.stderr, result.stderr)

    # 8. 真实模型入口的错误路径
    result = run("--check")
    check("check without key -> exit 1", result.returncode == 1 and "OPENAI_API_KEY" in result.stderr, result.stderr)
    result = run("--check", env_extra={"OPENAI_API_KEY": "dummy"})
    check(
        "check with dummy key -> SDK error path",
        result.returncode == 1 and ("openai" in result.stderr.lower() or "模型" in result.stderr),
        result.stderr[-300:],
    )
finally:
    import shutil
    shutil.rmtree(tmp, ignore_errors=True)

print()
print("FAILURES:", failures if failures else "none")
sys.exit(1 if failures else 0)
