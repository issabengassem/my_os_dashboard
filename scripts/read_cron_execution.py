"""Read Hermes attempt metadata and its timestamped output without changing the VPS."""
import json
import os
import sqlite3
import sys
from collections import deque
from datetime import datetime
from pathlib import Path

root = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes") / "cron"
job, execution = sys.argv[1:3]


def read_execution():
    with sqlite3.connect((root / "executions.db").as_uri() + "?mode=ro", uri=True) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute(
            """SELECT id, status, claimed_at, finished_at, error
               FROM executions WHERE job_id = ? AND (? = '' OR id = ?)
               ORDER BY claimed_at DESC LIMIT 100""",
            (job, execution, execution),
        ).fetchall()
    if not rows:
        return {"state": "missing", "execution": None}
    for row in rows:
        finish = row["finished_at"]
        # The scheduler names the Markdown artifact from the same finish second.
        artifact = root / "output" / job / (datetime.fromisoformat(finish).strftime("%Y-%m-%d_%H-%M-%S") + ".md") if finish else None
        try:
            if artifact:
                with artifact.open(encoding="utf-8", errors="replace") as stream:
                    log = "".join(deque(stream, maxlen=200))[-60000:]
                return {"state": "available", "execution": dict(row), "log": log, "source": "scheduler output"}
        except FileNotFoundError:
            pass
        if row["error"]:
            return {"state": "available", "execution": dict(row), "log": row["error"][-60000:], "source": "execution error"}
    return {"state": "missing", "execution": dict(rows[0])}


print(json.dumps(read_execution()))
