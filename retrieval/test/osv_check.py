#!/usr/bin/env python3
"""Checks the Python packages inside an image against OSV.dev (story PGO-135).

Asks the image itself what is installed, every site-packages on its path, so it
checks what runs and not what a lock says. Run by hand, on the host:

    retrieval/test/osv_check.py medxpert-retrieval-dvp-proxy:test

Prints every advisory with its severity and first fixed version. Exit code 0
when there are none, 1 otherwise. Only package names and versions go out.
"""

import json
import subprocess
import sys
import urllib.request

LIST = """
import importlib.metadata as m, json, subprocess
code = "import importlib.metadata as m, json; print(json.dumps([[d.metadata['Name'], d.version] for d in m.distributions()]))"
found = {(d.metadata["Name"], d.version) for d in m.distributions()}
found |= {tuple(x) for x in json.loads(subprocess.check_output(["/usr/local/bin/python3", "-c", code]))}
print(json.dumps(sorted(found)))
"""


def ask(path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body else None
    request = urllib.request.Request(f"https://api.osv.dev/v1/{path}", data, {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main() -> int:
    image = sys.argv[1]
    command = ["docker", "run", "--rm", "--entrypoint", "python", image, "-c", LIST]
    packages = json.loads(subprocess.check_output(command))
    queries = [{"package": {"name": n, "ecosystem": "PyPI"}, "version": v} for n, v in packages]
    results = ask("querybatch", {"queries": queries})["results"]
    if len(results) != len(packages):
        print("FAIL: OSV.dev did not answer for every package")
        return 1
    if any("next_page_token" in result for result in results):
        print("FAIL: OSV.dev has more advisories than fit in one answer; this list is not complete")
        return 1
    count = 0
    for (name, version), result in zip(packages, results):
        seen: set[str] = set()
        for item in result.get("vulns", []):
            advisory = ask(f"vulns/{item['id']}")
            names = {item["id"], *advisory.get("aliases", [])}
            if names & seen:
                continue
            seen |= names
            count += 1
            severity = advisory.get("database_specific", {}).get("severity", "unknown")
            fixed = sorted(
                {
                    event["fixed"]
                    for affected in advisory.get("affected", [])
                    if affected.get("package", {}).get("name", "").lower() == name.lower()
                    for span in affected.get("ranges", [])
                    if span["type"] != "GIT"
                    for event in span["events"]
                    if "fixed" in event
                }
            )
            print(f"{name} {version} {item['id']} {severity} fixed in {fixed or 'no version'}: {advisory.get('summary', '')}")
    print(f"{image}: {len(packages)} packages checked, {count} advisories")
    return 1 if count else 0


if __name__ == "__main__":
    sys.exit(main())
