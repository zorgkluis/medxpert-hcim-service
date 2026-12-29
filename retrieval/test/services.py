"""Retrieves everything the test provider offers through the retrieval service (story PGO-135).

Runs inside the retrieval service container, after smoke.py. run.sh copies the
catalogue and the test data of the test provider to /tmp/mock first. Checks:

1. every search in the catalogue, for every data service, returns status 200
   and exactly the test data of the provider;
2. documents and images, which use the separate route /gateway, arrive as sent;
3. a host that is not on the MedMij whitelist is refused.

Exit code 0 when all hold, 1 otherwise, with each failure printed.
"""

import json
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path

import httpx
from smoke import PROXY, target_header

MOCK = "https://mock"
SOURCE = Path("/tmp/mock")
STUDIES = f"{MOCK}/9000002/wado/studies"
# Without this list a data service that disappears from the catalogue would go unnoticed.
SERVICES = {"48", "49", "50", "51", "51-1", "61", "66", "9000002"}


def check_searches(failures: list[str]) -> Counter[str]:
    done: Counter[str] = Counter()
    today = datetime.now().strftime("%Y-%m-%d")
    catalogue = json.loads((SOURCE / "app/hcim/endpoints.json").read_text(encoding="utf-8"))
    for path, endpoint in catalogue.items():
        parts = re.fullmatch(r"/([^/]+)/(fhir/.+)", path)
        if parts is None:
            failures.append(f"{path}: unexpected path in the catalogue")
            continue
        service, resource = parts.groups()
        for match in endpoint["matches"]:
            query = [tuple(p.replace("{{TODAY}}", today).split("=", 1)) for p in match["required_params"]]
            name = f"{path}?{'&'.join(match['required_params'])}"
            response = httpx.get(
                f"{PROXY}/{resource}",
                params=query,
                headers={
                    "X-MGO-DVA-TARGET": target_header(f"{MOCK}/{service}"),
                    "Accept": f"application/fhir+json; fhirVersion={match['fhir_version']}",
                },
                timeout=30,
            )
            source = (SOURCE / "fhir/resources" / match["resource_path"]).read_text(encoding="utf-8")
            done[service] += 1
            if response.status_code != 200:
                failures.append(f"{name}: status {response.status_code}: {response.text[:200]}")
            elif response.json() != json.loads(source.replace("{{BASE_URL}}", f"{MOCK}/")):
                failures.append(f"{name}: the answer differs from the test data")
    if set(done) != SERVICES:
        failures.append(f"expected the data services {sorted(SERVICES)}, got {sorted(done)}")
    return done


def get_media(url: str) -> httpx.Response:
    return httpx.get(f"{PROXY}/gateway", headers={"X-MGO-MEDIA-RESOURCE-URL": url}, timeout=30)


def check_media(failures: list[str]) -> int:
    images = sorted((SOURCE / "static/imageavailability/dicom").glob("*.dcm"))
    documents = sorted((SOURCE / "static/pdfa").glob("*.pdf"))
    if not images or not documents:
        failures.append("no images or no documents in the test data")
    files = [(f"{MOCK}/9000002/dicom/{f.name}", f) for f in images]
    files += [(f"{MOCK}/static/pdfa/{f.name}", f) for f in documents]
    for url, file in files:
        response = get_media(url)
        if response.status_code != 200 or response.content != file.read_bytes():
            failures.append(f"{url}: status {response.status_code}, {len(response.content)} bytes, not the file")

    studies = ("1.2.752.24.7.3059655634.36522", "1.3.12.2.1107.5.1.7.130290.30000024082216430327200000003")
    kinds = {"": "multipart/related", "/metadata": "application/dicom+json", "/series": "application/dicom+json"}
    for study in studies:
        for suffix, kind in kinds.items():
            response = get_media(f"{STUDIES}/{study}{suffix}")
            if response.status_code != 200 or not response.headers.get("content-type", "").startswith(kind):
                failures.append(f"study {study}{suffix}: status {response.status_code}, expected {kind}")
    return len(files) + len(studies) * len(kinds)


def main() -> int:
    failures: list[str] = []
    searches = check_searches(failures)
    media = check_media(failures)
    status = get_media("https://example.org/x").status_code
    if status != 403:
        failures.append(f"a host outside the whitelist got status {status}, expected 403")
    for failure in failures:
        print(f"FAIL: {failure}")
    print(f"{sum(searches.values())} searches {dict(sorted(searches.items()))}, {media} documents and images, {len(failures)} failures")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
