"""Run every checked-in browser regression and static JS syntax check."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def main():
    scripts = sorted((ROOT / "src/snowfall/platform/static").rglob("*.js"))
    tests = sorted((ROOT / "tests").rglob("test_*.mjs"))
    if not scripts or not tests:
        raise SystemExit("Browser regression sources are missing")
    print(f"Checking {len(scripts)} scripts and {len(tests)} browser test files", flush=True)
    for script in scripts:
        subprocess.run(["node", "--check", str(script)], cwd=ROOT, check=True)
    # Separate invocations avoid Windows command-line length limits.
    for test in tests:
        subprocess.run(["node", "--test", str(test)], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
