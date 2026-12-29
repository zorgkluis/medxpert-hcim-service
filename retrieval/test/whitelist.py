"""The MedMij whitelist of the retrieval service on Valkey (work list 8.361).

The smoke test never reads the whitelist, because the test provider is exempted
from it. This runs the repository class of the ministry itself, inside the
retrieval service: it stores a list, reads it back, and refuses a host that is
not on it.
"""

import sys

from app.medmij.exceptions import WhitelistError
from app.medmij.repositories import RedisWhitelistRepository
from redis import Redis

store = Redis(host="valkey")
version = store.info("server").get("valkey_version")
if not version:
    sys.exit("FAIL: the store is not Valkey")

whitelist = RedisWhitelistRepository(store)
whitelist.refresh_cache(["provider.example"], "2026-12-29T00:00:00")
whitelist.assert_whitelisted("provider.example")
try:
    whitelist.assert_whitelisted("other.example")
except WhitelistError:
    print(f"OK: whitelist on Valkey {version}, an unknown host is refused")
else:
    sys.exit("FAIL: a host that is not on the whitelist is accepted")
