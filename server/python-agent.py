"""通过标准输入接收沙箱快照，返回 Agent 草稿。"""

import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from agent_demo import DUPLICATE_SIMILARITY, create_live_generator, run_once


if __name__ == "__main__":
    try:
        request = json.load(sys.stdin)
        options = request.get("options", {})
        draft = run_once(
            request["snapshot"],
            create_live_generator(raise_on_failure=True),
            max_calls=3,
            context_items=20,
            candidate_order=options.get("candidateOrder", "replies-first"),
            candidate_offset=options.get("candidateOffset", 0),
            max_context_chars=options.get("maxContextChars"),
            max_context_tokens=options.get("maxContextTokens"),
            dedupe_threshold=options.get(
                "dedupeThreshold", DUPLICATE_SIMILARITY),
            safety_mode=options.get(
                "safetyMode", os.environ.get("AGENT_SAFETY_MODE", "off")),
        )
        print(json.dumps(draft))
    except (RuntimeError, OSError, ValueError, KeyError, TypeError) as exc:
        print(exc, file=sys.stderr)
        sys.exit(1)
