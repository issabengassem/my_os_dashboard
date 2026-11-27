"""Exercise the VPS helper locally against a disposable Hermes home."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "hermes_memory.py"


class MemoryReadWriteTest(unittest.TestCase):
    def test_distinguishes_reads_and_requires_exact_revision(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            memories = root / "memories"
            memories.mkdir()
            memory = memories / "MEMORY.md"
            user = memories / "USER.md"
            original = b"  leading spaces\r\n---MEMFILES---\r\n\r\n"
            memory.write_bytes(original)

            def helper(*args, content=None):
                return json.loads(subprocess.check_output(
                    [sys.executable, str(SCRIPT), *args], input=content,
                    env={**os.environ, "HERMES_HOME": str(root), "PATH": ""},
                ))

            result = helper("read")["documents"]
            self.assertEqual(result["MEMORY.md"]["content"].encode(), original)
            self.assertEqual(result["USER.md"]["state"], "missing")
            self.assertEqual(helper("write", "USER.md", "0" * 64, content=b"")["state"], "conflict")
            self.assertFalse(user.exists())
            user.write_bytes(b"")
            self.assertEqual(helper("read")["documents"]["USER.md"]["state"], "empty")
            user.write_bytes(b"\xff")
            failure = helper("read")["documents"]["USER.md"]
            self.assertEqual(failure["state"], "error")
            self.assertIn("encoding", failure["detail"])
            self.assertNotIn("content", failure)

            revision = result["MEMORY.md"]["revision"]
            self.assertEqual(helper("write", "MEMORY.md", "0" * 64, content=b"")["state"], "conflict")
            self.assertEqual(memory.read_bytes(), original)
            self.assertEqual(helper("write", "MEMORY.md", revision, content=b"fixture replacement")["state"], "saved")
            self.assertEqual(memory.with_suffix(".md.bak").read_bytes(), original)
            self.assertEqual(memory.read_bytes(), b"fixture replacement")
            self.assertEqual(helper("write", "MEMORY.md", revision, content=b"")["state"], "conflict")
            self.assertEqual(memory.read_bytes(), b"fixture replacement")


if __name__ == "__main__":
    unittest.main()
