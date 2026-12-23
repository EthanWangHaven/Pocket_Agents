"""Compile and run the check of conversations that the tools' hooks tell of: made-up events are handed to the real
hook program (build the agent first), and the tools' settings are written in a temporary folder only.

    python tests/reach_check.py
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from agent_build import compile_check

with tempfile.TemporaryDirectory(prefix="remote-cli-reach-") as folder:
    exe = Path(folder) / "check.exe"
    compile_check("ReachCheck", exe, extra=[ROOT / "tests/ReachCheck.cs"])
    subprocess.run([str(exe), str(ROOT / "agent-windows/bin/RemoteCliAgent.exe")], check=True, timeout=120)
