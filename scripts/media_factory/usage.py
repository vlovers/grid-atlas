"""Tokens and wall time of a Claude Code session, read from its own log. Nothing is estimated.

Usage: python3 scripts/media_factory/usage.py <session.jsonl> [--since ISO-8601]
"""
import argparse
import json
from datetime import datetime

parser = argparse.ArgumentParser()
parser.add_argument("log"), parser.add_argument("--since", default="")
args = parser.parse_args()
calls, times = {}, []
for line in open(args.log):
    row = json.loads(line)
    stamp = row.get("timestamp") or ""
    if not stamp or stamp < args.since:
        continue
    times.append(stamp)
    message = row.get("message") or {}
    if row.get("type") == "assistant" and message.get("usage"):
        # one answer is logged once per content block; its last line carries the final count
        calls[message["id"]] = message["usage"]
total = {name: sum(u.get(key) or 0 for u in calls.values()) for name, key in (
    ("input", "input_tokens"), ("cache_write", "cache_creation_input_tokens"), ("cache_read", "cache_read_input_tokens"), ("output", "output_tokens"))}
clock = [datetime.fromisoformat(t.replace("Z", "+00:00")) for t in (min(times), max(times))]
print(json.dumps({"model_calls": len(calls), **total, "minutes": round((clock[1] - clock[0]).total_seconds() / 60, 1), "from": min(times), "to": max(times)}, indent=1))
