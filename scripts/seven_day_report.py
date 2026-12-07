"""Offline QA report runner; use a clean checkout and no live service credentials."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET


def run(command, cwd, output, env):
    try:
        with output.open("w", encoding="utf-8") as stream:
            return subprocess.run(command, cwd=cwd, env=env, stdout=stream,
                                  stderr=subprocess.STDOUT, check=False).returncode
    except OSError as exc:
        output.write_text(str(exc), encoding="utf-8")
        return 127


def junit_cases(path):
    if not path.exists():
        return []
    cases = []
    for test in ET.parse(path).iter("testcase"):
        status = next((name for name in ("error", "failure", "skipped")
                       if test.find(name) is not None), "passed")
        detail = test.find(status) if status != "passed" else None
        cases.append({"name": test.get("classname", "")+"::"+test.get("name", ""),
                      "status": status, "time": test.get("time", ""),
                      "detail": detail.get("message", "") if detail is not None else "",
                      "metrics": {p.get("name"):p.get("value") for p in test.findall("properties/property")}})
    return cases


def tap_cases(path):
    cases = []
    if path.exists():
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            match = re.match(r"^(not ok|ok) \d+ - (.+)$", line)
            if match:
                name = match[2]
                status = "skipped" if "# SKIP" in name else "passed" if match[1] == "ok" else "failure"
                cases.append({"name": name, "status": status})
    return cases


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="qa-reports/v2914f")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    # Never forward deployment credentials, database URLs, tokens or .env values.
    # Test fixtures allocate their own databases; the report deliberately excludes
    # live provider and PostgreSQL testing, which have separate CI coverage.
    allowed = {"PATH","SYSTEMROOT","WINDIR","TEMP","TMP","TMPDIR","HOME","USERPROFILE",
               "LANG","LC_ALL","PYTHONIOENCODING","VIRTUAL_ENV"}
    env = {k:v for k,v in os.environ.items() if k.upper() in allowed}
    env["PYTHONIOENCODING"] = "utf-8"
    xml = out/"python.xml"
    if xml.exists():
        xml.unlink()
    py = run([sys.executable,"-m","pytest","-q","-rA","--junitxml="+str(xml)],
             root,out/"python.log",env)
    browser_files = sorted(str(p.relative_to(root)) for p in (root/"tests").glob("test_*.mjs"))
    node = run(["node","--test","--test-reporter=tap",*browser_files],
               root,out/"browser.log",env) if browser_files else 127
    python_cases = junit_cases(xml)
    browser_cases = tap_cases(out/"browser.log")
    result = {"python_exit":py,"browser_exit":node,
              "python":python_cases,"browser":browser_cases,
              "not_verified":["Real Discord OAuth or provider login",
                              "Live browser rendering, touch, network, audio and R2 artwork",
                              "Live Railway database or actual prize payment",
                              "PostgreSQL integration (separate CI job)"]}
    (out/"report.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    lines = ["# Operation Snowfall — v2.9.14f QA report","",
             "Synthetic test players only. No live prize payout.",""]
    for label,code,cases in (("Python",py,python_cases),("Browser contracts",node,browser_cases)):
        counts = {s:sum(c["status"]==s for c in cases) for s in ("passed","failure","error","skipped")}
        lines += [f"## {label}: {'PASS' if code==0 and cases else 'FAIL / NO RESULTS'}",
                  f"Exit {code}; {counts['passed']} passed, {counts['failure']+counts['error']} failed, {counts['skipped']} skipped.",""]
        for case in cases:
            lines.append(f"- {case['status'].upper()}: {case['name']}")
            if case.get("metrics"):
                lines.append("  - "+", ".join(f"{k}={v}" for k,v in case["metrics"].items()))
            if case.get("detail"):
                lines.append("  - "+case["detail"].replace("\n"," ")[:500])
        lines.append("")
    lines += ["## Not verified by this offline report",""]+["- "+x for x in result["not_verified"]]
    (out/"report.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    for label, code, cases in (("Python", py, python_cases), ("Browser", node, browser_cases)):
        counts = {state: sum(c["status"] == state for c in cases)
                  for state in ("passed", "failure", "error", "skipped")}
        print(f"{label}: exit={code}; {counts}")
        for case in cases:
            if case["status"] in ("failure", "error"):
                print(f"FAILED: {case['name']} — {case.get('detail', 'see browser.log')}")
            if "v2914f" in case["name"] and case.get("metrics"):
                print(f"SIMULATION {case['name']}: {case['metrics']}")
    return 0 if py==node==0 and python_cases and browser_cases else 1


if __name__ == "__main__":
    raise SystemExit(main())
