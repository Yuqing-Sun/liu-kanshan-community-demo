"""Minimal bridge stub for Node-side regression tests; no model or SDK needed."""

import json
import sys

request = json.load(sys.stdin)
print(json.dumps({
    "action": {
        "action": "reply",
        "post_id": "p1",
        "reply_to_id": "c1",
        "text": "stub bridge reply [表情:好奇]",
    },
    "meta": {"adapter": "stub-python", "latencyMs": 1},
}, ensure_ascii=False))
