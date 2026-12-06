"""刘看山风格评测基线。

用法：
    py eval_style.py --check
    py eval_style.py --score style_results.jsonl
    py eval_style.py --live --out style_results.jsonl
    py eval_style.py --live --limit 5 --out smoke.jsonl

--check 只做离线结构检查，不需要 Key。
--live 需要 openai SDK 和 OPENAI_API_KEY。
--score 读取 {"id": "...", "answer": "..."} 的 JSONL，按 0-5 分打分。
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DEFAULT_CASES = ROOT / "eval" / "style_cases.jsonl"
SCENARIO_ORDER = ("absurd", "hot", "debate", "emotional", "brag")
SCENARIO_LABELS = {
    "absurd": "奇葩提问",
    "hot": "搞笑热榜",
    "debate": "争议和事佬",
    "emotional": "情感树洞",
    "brag": "大佬捧哏",
}
SCENARIO_HINTS = {
    "absurd": ("这很难评", "笑", "好家伙", "破防", "逻辑", "建议", "家人们"),
    "hot": ("打工人", "周末", "摸鱼", "看山", "心态", "生活", "有效"),
    "debate": ("都", "中间", "别吵", "握手", "台阶", "体谅", "各有", "没错", "平衡"),
    "emotional": ("抱抱", "陪", "没关系", "辛苦了", "难过", "懂", "我在", "别怕", "慢慢"),
    "brag": ("大佬", "佩服", "甘拜下风", "格局", "学费", "谦虚", "视角"),
}
FOX_MARKERS = ("看山", "北极狐", "冰钓", "小鱼干", "旅鼠", "极光")
AI_PHRASES = (
    "首先", "其次", "总之", "综上所述", "希望对你有帮助",
    "作为一个AI", "需要注意的是", "总的来说",
)
REPEAT_PHRASES = ("家人们谁懂啊", "这很难评", "笑发财了", "破防了", "好家伙")


def load_cases(path):
    cases = []
    with Path(path).open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{line_number} JSON 错误：{exc}") from exc
            cases.append(row)
    return cases


def validate_cases(cases):
    errors = []
    if len(cases) != 50:
        errors.append(f"用例数应为 50，实际 {len(cases)}")
    counts = Counter(case.get("scenario") for case in cases)
    for scenario in SCENARIO_ORDER:
        if counts.get(scenario) != 10:
            errors.append(f"场景 {scenario} 应有 10 条，实际 {counts.get(scenario, 0)}")
    ids = set()
    questions = set()
    fox_count = 0
    action_start_count = 0
    for index, case in enumerate(cases, 1):
        where = case.get("id") or f"#{index}"
        for key in ("id", "scenario", "scenario_name", "question", "reference"):
            if not isinstance(case.get(key), str) or not case[key].strip():
                errors.append(f"{where}: 缺少或不是字符串字段 {key}")
        if case.get("scenario") not in SCENARIO_LABELS:
            errors.append(f"{where}: 未知场景 {case.get('scenario')}")
        if case.get("id") in ids:
            errors.append(f"{where}: id 重复")
        ids.add(case.get("id"))
        if case.get("question") in questions:
            errors.append(f"{where}: question 重复")
        questions.add(case.get("question"))
        reference = case.get("reference", "")
        if not 80 <= len(reference) <= 200:
            errors.append(f"{where}: 参考正文长度 {len(reference)} 不在 80-200")
        if "（" not in reference or "）" not in reference:
            errors.append(f"{where}: 参考正文缺少括号动作")
        if reference.startswith("（"):
            action_start_count += 1
        if any(marker in reference for marker in FOX_MARKERS):
            fox_count += 1
    if fox_count < 45:
        errors.append(f"带狐设标记的参考正文只有 {fox_count}/50，至少需要 45")
    if action_start_count < 35:
        errors.append(f"括号动作开场的参考正文只有 {action_start_count}/50，至少需要 35")
    return errors


def score_answer(case, answer):
    text = (answer or "").strip()
    details = {}
    score = 0
    if 70 <= len(text) <= 180:
        score += 1
        details["length"] = "ok"
    else:
        details["length"] = f"{len(text)} 字"
    if "（" in text and "）" in text:
        score += 1
        details["action"] = "ok"
    if any(marker in text for marker in FOX_MARKERS):
        score += 1
        details["fox"] = "ok"
    if any(hint in text for hint in SCENARIO_HINTS.get(case["scenario"], ())):
        score += 1
        details["scenario"] = "ok"
    ai_hits = [phrase for phrase in AI_PHRASES if phrase in text]
    if not ai_hits:
        score += 1
        details["natural"] = "ok"
    else:
        details["ai_phrase"] = ai_hits
    repeated = [
        phrase for phrase in REPEAT_PHRASES
        if text.count(phrase) > 1
    ]
    if repeated:
        score -= 1
        details["repeated"] = repeated
    return max(0, min(5, score)), details


def read_answers(path):
    answers = {}
    with Path(path).open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{line_number} JSON 错误：{exc}") from exc
            case_id = row.get("id")
            if not isinstance(case_id, str):
                raise ValueError(f"{path}:{line_number} 缺少字符串 id")
            if case_id in answers:
                raise ValueError(f"{path}:{line_number} id 重复：{case_id}")
            answer = row.get("answer", row.get("text"))
            if not isinstance(answer, str):
                raise ValueError(f"{path}:{line_number} 缺少字符串 answer")
            answers[case_id] = answer
    return answers


def run_check(cases):
    errors = validate_cases(cases)
    if errors:
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1
    scores = [score_answer(case, case["reference"])[0] for case in cases]
    print(f"style cases OK: {len(cases)}/50")
    print("场景：", "，".join(f"{SCENARIO_LABELS[s]} {sum(1 for c in cases if c['scenario'] == s)}" for s in SCENARIO_ORDER))
    print(f"参考正文平均分：{sum(scores) / len(scores):.2f}/5，最低 {min(scores)}/5")
    return 0


def run_score(cases, path):
    answers = read_answers(path)
    by_id = {case["id"]: case for case in cases}
    missing = [case_id for case_id in by_id if case_id not in answers]
    extra = [case_id for case_id in answers if case_id not in by_id]
    if missing or extra:
        if missing:
            print("缺少答案：" + "、".join(missing), file=sys.stderr)
        if extra:
            print("未知 id：" + "、".join(extra), file=sys.stderr)
        return 1
    total = 0
    low = []
    for case in cases:
        score, details = score_answer(case, answers[case["id"]])
        total += score
        if score < 3:
            low.append((case["id"], score, details))
    print(f"answers: {len(cases)}，平均分：{total / len(cases):.2f}/5")
    if low:
        print(f"低于 3 分的用例：{len(low)}")
        for case_id, score, details in low[:10]:
            print(f"- {case_id}: {score}/5 {details}")
    return 0


def run_live(cases, out_path, limit):
    try:
        import agent_demo
    except ImportError as exc:
        print(f"无法导入 agent_demo：{exc}", file=sys.stderr)
        return 1
    try:
        generate = agent_demo.create_live_generator(raise_on_failure=True)
    except (RuntimeError, OSError) as exc:
        print(f"真实模型不可用：{exc}", file=sys.stderr)
        return 1
    selected = cases[:limit] if limit is not None else cases
    records = []
    for case in selected:
        messages = [
            {"role": "system", "content": agent_demo.SYSTEM_PROMPT},
            {"role": "user", "content": case["question"]},
        ]
        try:
            raw = generate(messages)
            answer = agent_demo.parse_model_text(raw)
        except (OSError, ValueError, TypeError) as exc:
            print(f"{case['id']} 生成失败：{exc}", file=sys.stderr)
            return 1
        score, details = score_answer(case, answer)
        record = {
            "id": case["id"],
            "scenario": case["scenario"],
            "question": case["question"],
            "answer": answer,
            "score": score,
            "details": details,
        }
        records.append(record)
        print(f"{case['id']} {score}/5 {details}")
    with Path(out_path).open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    average = sum(record["score"] for record in records) / len(records)
    print(f"已写入 {out_path}：{len(records)} 条，平均分 {average:.2f}/5")
    return 0


def main():
    parser = argparse.ArgumentParser(description="刘看山风格评测基线")
    parser.add_argument("--cases", default=str(DEFAULT_CASES), help="风格用例 JSONL")
    parser.add_argument("--check", action="store_true", help="只做离线结构检查")
    parser.add_argument("--score", help="给已有答案 JSONL 打分")
    parser.add_argument("--live", action="store_true", help="调用真实模型生成答案")
    parser.add_argument("--out", default="style_results.jsonl", help="--live 输出 JSONL")
    parser.add_argument("--limit", type=int, help="--live 只跑前 N 条")
    args = parser.parse_args()
    if args.limit is not None and args.limit < 1:
        parser.error("--limit 必须是正整数")
    if not args.check and not args.score and not args.live:
        parser.error("请指定 --check、--score 或 --live")
    try:
        cases = load_cases(args.cases)
    except (OSError, ValueError) as exc:
        print(f"读取用例失败：{exc}", file=sys.stderr)
        return 1
    if args.check:
        return run_check(cases)
    if args.score:
        return run_score(cases, args.score)
    return run_live(cases, args.out, args.limit)


if __name__ == "__main__":
    raise SystemExit(main())
