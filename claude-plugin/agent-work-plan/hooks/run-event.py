#!/usr/bin/env python3
# BSD 3-Clause License
# Copyright (c) 2026, Xnerv Wang
# All rights reserved.

"""One command per event: runs the scripts TABLE lists for the event on standard input with hook_runner.py, and
prints one answer for them all.

    python3 run-event.py "<plugin data directory>" < hook input
"""
import os
import sys

# Set before the import below: see inject-work-plan.py.
sys.dont_write_bytecode = not getattr(sys, "pycache_prefix", None)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import hook_runner  # noqa: E402

# Event name -> the scripts to run, in order, each with the seconds it may take. The command's timeout in hooks.json
# is their sum for that event. record-background.py goes first on Stop, so that a script after it that uses up the time
# does not keep the conversation's background work from being recorded.
TABLE = {
    "UserPromptSubmit": [("tell-time-zone.py", 5), ("tell-reply-images.py", 5), ("tell-message-from.py", 5),
                         ("skill-list.py", 5), ("tell-skill-search.py", 5)],
    "PostToolBatch": [("remind-work-plan.py", 15), ("refresh-work-plan.py", 15)],
    "Stop": [("record-background.py", 10), ("nudge-work-plan.py", 30), ("refresh-work-plan.py", 15), ("skill-list.py", 5)],
    "SessionStart": [("tell-time-zone.py", 5), ("tell-reply-images.py", 5), ("tell-skill-search.py", 5)],
}

if __name__ == "__main__":
    sys.exit(hook_runner.main(TABLE, "claude"))
