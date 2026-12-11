"""Smoke test of the retrieval images (story PGO-58, SRS E171).

Runs inside the retrieval service container, which has jwcrypto and httpx in
its environment and the two keys of the target token in secrets/dva_target, as PEM.
Builds the header X-MGO-DVA-TARGET the way a caller does (a JWT with the claims
url, iat and exp, signed with ES256, encrypted with RSA-OAEP-256 and A256GCM),
asks the retrieval service for the patient of data service 49 of the test
provider, and checks that a FHIR Bundle with a Patient comes back.

Exit code 0 when it holds, 1 otherwise, with the reason printed.
"""

import json
import sys
import time

import httpx
from jwcrypto import jwe, jwk, jwt

PROXY = "http://127.0.0.1:8001"
TARGET = "https://mock/49"
KEYS = "/app/secrets/dva_target"


def target_header(url: str) -> str:
    with open(f"{KEYS}/placeholder_jwt_signing.key", encoding="utf-8") as f:
        signing_key = jwk.JWK.from_pem(f.read().encode())
    with open(f"{KEYS}/jwe.pub", encoding="utf-8") as f:
        encryption_key = jwk.JWK.from_pem(f.read().encode())
    now = int(time.time())
    token = jwt.JWT(header={"alg": "ES256"}, claims={"url": url, "iat": now, "exp": now + 60})
    token.make_signed_token(signing_key)
    envelope = jwe.JWE(
        token.serialize().encode(),
        protected=json.dumps({"alg": "RSA-OAEP-256", "enc": "A256GCM", "cty": "JWT"}),
    )
    envelope.add_recipient(encryption_key)
    return envelope.serialize(compact=True)


def main() -> int:
    for _ in range(60):
        try:
            if httpx.get(f"{PROXY}/health", timeout=2).status_code < 500:
                break
        except httpx.HTTPError:
            pass
        time.sleep(1)
    else:
        print("FAIL: the retrieval service did not answer on /health within 60 seconds")
        return 1

    response = httpx.get(
        f"{PROXY}/fhir/Patient",
        params={"_include": "Patient:general-practitioner"},
        headers={"X-MGO-DVA-TARGET": target_header(TARGET), "Accept": "application/fhir+json; fhirVersion=3.0"},
        timeout=30,
    )
    if response.status_code != 200:
        print(f"FAIL: status {response.status_code}: {response.text[:500]}")
        return 1
    body = response.json()
    kinds = sorted({entry["resource"]["resourceType"] for entry in body.get("entry", [])})
    if body.get("resourceType") != "Bundle" or "Patient" not in kinds:
        print(f"FAIL: expected a Bundle with a Patient, got {body.get('resourceType')} with {kinds}")
        return 1
    print(f"OK: status 200, Bundle with {kinds}, MedMij-Request-ID {response.headers.get('MedMij-Request-ID')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
