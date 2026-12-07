"""Writes to Supabase ONLY through the public.lf_ingest() database function.

The job holds no Supabase key with table access. It uses the project's public (publishable)
key plus LEADFINDER_INGEST_SECRET; the database checks the secret's hash and only lets this
job read/write the lead finder's own lf_* bookkeeping. It cannot read client data."""
import os

import httpx


class IngestError(Exception):
    pass


class IngestDB:
    def __init__(self, url: str | None = None, public_key: str | None = None, secret: str | None = None):
        self.url = (url or os.environ["SUPABASE_URL"]).rstrip("/") + "/rest/v1/rpc/lf_ingest"
        key = public_key or os.environ["SUPABASE_PUBLISHABLE_KEY"]
        self.secret = (secret or os.environ["LEADFINDER_INGEST_SECRET"]).strip()  # ignore pasted spaces/newlines
        headers = {"apikey": key, "Content-Type": "application/json"}
        if key.startswith("eyJ"):  # legacy anon JWT
            headers["Authorization"] = f"Bearer {key}"
        self.c = httpx.Client(timeout=30, headers=headers)

    def _call(self, action: str, payload: dict | None = None) -> dict:
        r = self.c.post(self.url, json={"p_secret": self.secret, "p_action": action, "p_payload": payload or {}})
        if r.status_code >= 400:
            raise IngestError(f"lf_ingest {action} HTTP {r.status_code}")
        return r.json()

    def settings(self) -> dict:
        return self._call("settings")

    def seen(self, keys) -> set[str]:
        keys, out = list(keys), set()
        for i in range(0, len(keys), 1000):
            out |= set(self._call("seen", {"keys": keys[i:i + 1000]}).get("seen") or [])
        return out

    def existing_name_keys(self, keys) -> set[str]:
        keys = [k for k in keys if k != "unnamed"]
        return set(self._call("names", {"keys": keys}).get("existing") or []) if keys else set()

    def insert_lead(self, row: dict) -> bool:
        return bool(self._call("insert_lead", row).get("inserted"))

    def mark_seen(self, rows: list[dict]) -> None:
        for i in range(0, len(rows), 2000):
            self._call("mark_seen", {"rows": rows[i:i + 2000]})

    def log_run(self, row: dict) -> dict:
        return self._call("log_run", row)
