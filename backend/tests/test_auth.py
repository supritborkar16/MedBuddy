from fastapi.testclient import TestClient

from app.main import app

c = TestClient(app)


def test_token_guards_every_route_but_health(monkeypatch):
    monkeypatch.setenv("MEDBUDDY_API_TOKEN", "t0ken")
    assert c.get("/health").status_code == 200
    for method, path in [("delete", "/personal-data"), ("post", "/import"), ("post", "/review-queue/1/verify"), ("get", "/medications")]:
        assert getattr(c, method)(path).status_code == 401, path
        assert getattr(c, method)(path, headers={"Authorization": "Bearer wrong"}).status_code == 401, path
    assert c.get("/medications", headers={"Authorization": "Bearer t0ken"}).status_code == 200


def test_no_cors_headers_by_default():
    r = c.options("/medications", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "DELETE"})
    assert "access-control-allow-origin" not in r.headers
