"""刘看山 Agent 的 20 条质量基线。

`--check` 只校验快照结构与预期动作，不需要模型或 API Key，可放进 CI。
`--live` 用真实模型逐条运行并把结果写成 JSONL；需要 OPENAI_API_KEY。
"""

import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import agent_demo  # noqa: E402


def load_cases(path):
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    cases = payload.get("cases") if isinstance(payload, dict) else payload
    if not isinstance(cases, list):
        raise ValueError("质量基线必须是 cases 数组")
    return cases


def check_cases(cases):
    if len(cases) < 20:
        raise ValueError(f"质量基线至少需要 20 条，当前 {len(cases)} 条")
    problems = []
    seen = set()
    for index, case in enumerate(cases):
        label = f"cases[{index}]"
        if not isinstance(case, dict):
            problems.append(f"{label} 不是对象")
            continue
        case_id = case.get("id")
        if not isinstance(case_id, str) or not case_id.strip():
            problems.append(f"{label}.id 必须是非空字符串")
        elif case_id in seen:
            problems.append(f"{label}.id 重复：{case_id}")
        else:
            seen.add(case_id)
        expected = case.get("expected_action")
        if expected not in agent_demo.VALID_ACTIONS:
            problems.append(f"{label}.expected_action 必须是 comment/reply/skip")
        if not isinstance(case.get("rubric"), str) or not case["rubric"].strip():
            problems.append(f"{label}.rubric 必须是非空说明")
        snapshot = case.get("snapshot")
        try:
            agent_demo.validate_snapshot(snapshot)
        except (TypeError, ValueError) as exc:
            problems.append(f"{label}.snapshot 不合法：{exc}")
    if problems:
        raise ValueError("\n".join(problems))


def compact_error(exc):
    return " ".join(str(exc).split())[:240]


def run_live(cases, out_path, strict, candidate_order):
    try:
        generate = agent_demo.create_live_generator(raise_on_failure=True)
    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        print(f"真实模型不可用：{compact_error(exc)}", file=sys.stderr)
        return 1
    results = []
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="\n") as handle:
        for case in cases:
            started = time.perf_counter()
            record = {
                "id": case["id"],
                "expected_action": case["expected_action"],
                "rubric": case["rubric"],
            }
            try:
                draft = agent_demo.run_once(
                    case["snapshot"], generate, candidate_order=candidate_order
                )
                record.update({
                    "actual_action": draft["action"],
                    "post_id": draft["post_id"],
                    "reply_to_id": draft["reply_to_id"],
                    "text": draft["text"],
                    "matches": draft["action"] == case["expected_action"],
                })
            except (OSError, RuntimeError, ValueError, TypeError) as exc:
                record.update({
                    "actual_action": None,
                    "matches": False,
                    "error": compact_error(exc),
                })
            record["elapsed_ms"] = round((time.perf_counter() - started) * 1000, 1)
            results.append(record)
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
            handle.flush()
            print(
                f"{record['id']}: expected={record['expected_action']} "
                f"actual={record.get('actual_action')} "
                f"match={record['matches']} {record['elapsed_ms']}ms"
            )

    matched = sum(1 for row in results if row["matches"])
    errors = sum(1 for row in results if row.get("error"))
    skipped = sum(1 for row in results if row.get("actual_action") == "skip")
    print()
    print(f"cases: {len(results)}  matches: {matched}/{len(results)}  "
          f"skips: {skipped}  errors: {errors}")
    print(f"results: {out}")
    if errors or (strict and matched != len(results)):
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description="刘看山 Agent 质量基线")
    parser.add_argument("--cases", default=str(HERE / "eval" / "quality_cases.json"))
    parser.add_argument("--check", action="store_true", help="只做结构校验，不调用模型")
    parser.add_argument("--live", action="store_true", help="调用真实模型逐条评测")
    parser.add_argument("--out", default=str(HERE / "eval" / "quality_results.jsonl"))
    parser.add_argument("--strict", action="store_true", help="live 模式下预期动作不匹配即失败")
    parser.add_argument("--candidate-order", default="replies-first",
                        choices=agent_demo.CANDIDATE_ORDERS)
    args = parser.parse_args()

    try:
        cases = load_cases(args.cases)
        check_cases(cases)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"质量基线不可用：{exc}", file=sys.stderr)
        return 1

    if args.check:
        print(f"quality cases OK: {len(cases)}/{len(cases)} structurally valid")
        return 0
    if not args.live:
        parser.error("需要 --check 或 --live")
    return run_live(cases, args.out, args.strict, args.candidate_order)


if __name__ == "__main__":
    sys.exit(main())
