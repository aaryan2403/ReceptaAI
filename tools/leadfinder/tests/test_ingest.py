import json

import httpx
import pytest
import respx

from leadfinder.ingest import IngestDB, IngestError

RPC = "https://p.supabase.co/rest/v1/rpc/lf_ingest"


def db():
    return IngestDB("https://p.supabase.co", "sb_publishable_x", "s" * 64)


@respx.mock
def test_every_call_goes_to_the_single_rpc_with_secret_and_public_key():
    route = respx.post(RPC).mock(return_value=httpx.Response(200, json={"seen": ["a.com/1"]}))
    assert db().seen(["a.com/1", "b.com/2"]) == {"a.com/1"}
    req = route.calls[0].request
    body = json.loads(req.content)
    assert body == {"p_secret": "s" * 64, "p_action": "seen", "p_payload": {"keys": ["a.com/1", "b.com/2"]}}
    assert req.headers["apikey"] == "sb_publishable_x" and "authorization" not in req.headers


@respx.mock
def test_insert_and_names():
    respx.post(RPC).mock(side_effect=[httpx.Response(200, json={"inserted": True}),
                                      httpx.Response(200, json={"existing": ["acme"]})])
    d = db()
    assert d.insert_lead({"x": 1}) is True
    assert d.existing_name_keys(["acme", "unnamed"]) == {"acme"}


@respx.mock
def test_bad_secret_raises_without_leaking_body():
    respx.post(RPC).mock(return_value=httpx.Response(401, json={"message": "invalid ingest secret"}))
    with pytest.raises(IngestError, match="HTTP 401"):
        db().settings()


def test_no_names_skips_call():
    assert db().existing_name_keys(["unnamed"]) == set()
