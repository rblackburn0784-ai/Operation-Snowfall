"""Regression test against the actual ASGI response, not just playlist metadata."""
from types import SimpleNamespace

from fastapi.testclient import TestClient

from snowfall.platform.api import APISettings, create_app


def test_radio_csp_permits_only_the_soundtrack_bucket_and_local_preview():
    cfg = APISettings("postgresql://unused", "web-qa-2026", "http://testserver",
                      cookie_secure=False)
    app = create_app(cfg, identity=SimpleNamespace(), game=SimpleNamespace())
    # No lifespan or database access required for the lightweight health route.
    response = TestClient(app).get("/v1/health")
    assert response.status_code == 200
    assert_radio_policy(response.headers["content-security-policy"])


def assert_radio_policy(policy):
    directives = dict((parts[0], parts[1:]) for parts in
                      (item.split() for item in policy.split(";")) if parts)
    origin = "https://pub-7fff57b508884e0aa219f95ff6531eac.r2.dev"
    artwork_origin = "https://pub-4a64d40ff594486598346c74ef331a0f.r2.dev"
    assert directives["img-src"] == ["'self'", "data:", origin, artwork_origin]
    assert directives["media-src"] == ["'self'", "blob:", origin]
    assert directives["default-src"] == ["'self'"]
    assert directives["script-src"] == ["'self'"]
    assert directives["connect-src"] == ["'self'"]
    assert directives["object-src"] == ["'none'"]
    assert directives["frame-ancestors"] == ["'none'"]
    assert directives["form-action"] == ["'self'"]
    assert directives["frame-src"] == ["https://e.widgetbot.io"]
