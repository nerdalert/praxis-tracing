#!/usr/bin/env python3
"""Export only the reviewed synthetic comparison and redacted receipt fields."""
import argparse
import json
import math
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("run", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()

source = json.loads((args.run / "history-evaluation.json").read_text())
models = {"Qwen/Qwen3-0.6B", "Qwen/Qwen3-1.7B"}
labels = {"SIMPLE", "MEDIUM", "COMPLEX", "REASONING"}
scenes = [
    ("proof_vs_fact-simple", "Fact lookup · FULL"),
    ("proof_vs_fact-high", "Proof · FULL"),
    ("proof_vs_fact-latest-turn-only", "Proof · latest turn"),
]
by_id = {case["request_user"]: case for case in source["cases"]}
qualification = json.loads((args.run / "qualification-before-rollout.json").read_text())
final = json.loads((args.run / "qualification-after-rollout.json").read_text())
if qualification["result"] != "passed-before-rollout" or final["result"] != "passed":
    raise ValueError("expected a complete passing mode and rollback run")
by_id["history-streaming-proof"] = next(
    check["pilot_progressive_sse"] for check in qualification["checks"]
    if isinstance(check, dict) and isinstance(check.get("pilot_progressive_sse"), dict)
    and check["pilot_progressive_sse"]["kind"] == "real"
)
scenes.append(("streaming-proof", "Streaming proof"))
def revision(name: str) -> str:
    value = (args.run / name).read_text().strip()
    if not re.fullmatch(r"[0-9a-f]{40}", value):
        raise ValueError(f"invalid source revision in {name}")
    return value


if not re.fullmatch(r"[0-9]{8}T(?:[0-9]{6}Z-[0-9]+|-trusted-pilot-final-[0-9a-f]{8})", args.run.name):
    raise ValueError("expected the recorded Kind run identifier")
report = {
    "source": args.run.name,
    "aiRevision": revision("ai-revision.txt"),
    "coreRevision": revision("core-revision.txt"),
    "scenes": [],
}
for suffix, title in scenes:
    case = by_id["history-" + suffix]
    receipt = case["backend_receipt"]
    body = json.loads(receipt["body_text"])
    model = case["selected_model"]
    ranks = case["ranks"]
    if (model not in models or body["model"] != model or receipt["authorization_present"]
            or receipt["path"] != "/v1/chat/completions" or receipt["method"] != "POST"
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", receipt["request_id"])
            or len(ranks) != 4 or {r["label"] for r in ranks} != labels
            or any(not math.isfinite(r["score"]) or abs(r["score"]) > 1 for r in ranks)):
        raise ValueError(f"unexpected evidence for {suffix}")
    first = case["sse_first_event_ms"]
    terminal = case["sse_terminal_ms"]
    if suffix == "streaming-proof" and not (0 <= first < terminal < case["elapsed_ms"]):
        raise ValueError(f"stream timing is missing or inconsistent for {suffix}")
    report["scenes"].append({
        "title": title, "requestedModel": case["client_model"] if case["client_model"] in models else None,
        "model": model, "ranks": ranks, "requestId": receipt["request_id"],
        "path": receipt["path"], "outputLimit": body.get("max_completion_tokens", body.get("max_tokens")),
        "firstEventMs": first, "terminalMs": terminal, "classifierMs": case["classifier_latency_ms"],
    })
args.output.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
