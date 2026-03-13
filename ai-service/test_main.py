"""
Unit and integration tests for the PosturePomodoro AI service.

Run with:
    pip install pytest anyio[asyncio] httpx
    pytest ai-service/test_main.py -v
"""

import pytest
from httpx import AsyncClient, ASGITransport
from starlette.testclient import TestClient

from main import app, _frontal_score, _classify, _latest, _lock

pytestmark = pytest.mark.anyio


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

class _Lm:
    """Minimal landmark stub with x/y attributes."""
    def __init__(self, x: float, y: float):
        self.x = x
        self.y = y


def _make_landmarks(
    nose_x=0.5, nose_y=0.3,
    l_shoulder_x=0.4, l_shoulder_y=0.5,
    r_shoulder_x=0.6, r_shoulder_y=0.5,
):
    """Build a 33-landmark list (only indices 0, 11, 12 are used)."""
    lm = [_Lm(0, 0)] * 33
    lm[0]  = _Lm(nose_x, nose_y)
    lm[11] = _Lm(l_shoulder_x, l_shoulder_y)
    lm[12] = _Lm(r_shoulder_x, r_shoulder_y)
    return lm


# ---------------------------------------------------------------------------
# _frontal_score tests
# ---------------------------------------------------------------------------

class TestFrontalScore:
    def test_good_upright_posture_returns_high_score(self):
        """Nose well above shoulder line → high score."""
        lm = _make_landmarks(
            nose_y=0.2,
            l_shoulder_x=0.35, l_shoulder_y=0.55,
            r_shoulder_x=0.65, r_shoulder_y=0.55,
        )
        score = _frontal_score(lm)
        assert score is not None
        assert score >= 70

    def test_looking_down_returns_low_score(self):
        """Nose at the same level as the shoulders → low head score."""
        lm = _make_landmarks(
            nose_y=0.5,
            l_shoulder_x=0.35, l_shoulder_y=0.5,
            r_shoulder_x=0.65, r_shoulder_y=0.5,
        )
        score = _frontal_score(lm)
        assert score is not None
        assert score <= 40

    def test_level_shoulders_better_than_tilted(self):
        """Level shoulders should score higher than tilted ones."""
        lm_level = _make_landmarks(
            nose_y=0.2,
            l_shoulder_x=0.35, l_shoulder_y=0.55,
            r_shoulder_x=0.65, r_shoulder_y=0.55,
        )
        lm_tilted = _make_landmarks(
            nose_y=0.2,
            l_shoulder_x=0.35, l_shoulder_y=0.45,
            r_shoulder_x=0.65, r_shoulder_y=0.65,
        )
        assert (_frontal_score(lm_level) or 0) >= (_frontal_score(lm_tilted) or 0)

    def test_narrow_shoulders_returns_none(self):
        """Shoulder width below threshold → None (unreliable data)."""
        lm = _make_landmarks(
            l_shoulder_x=0.50, l_shoulder_y=0.5,
            r_shoulder_x=0.52, r_shoulder_y=0.5,  # width = 0.02 < 0.05
        )
        assert _frontal_score(lm) is None

    def test_score_in_range(self):
        """Returned score (when not None) must be in [0, 100]."""
        lm = _make_landmarks()
        score = _frontal_score(lm)
        if score is not None:
            assert 0 <= score <= 100


# ---------------------------------------------------------------------------
# _classify tests
# ---------------------------------------------------------------------------

class TestClassify:
    def test_good_posture(self):
        assert _classify(85.0) == "good"
        assert _classify(80.0) == "good"

    def test_warning_posture(self):
        assert _classify(70.0) == "warning"
        assert _classify(60.0) == "warning"

    def test_bad_posture(self):
        assert _classify(59.9) == "bad"
        assert _classify(20.0) == "bad"

    def test_custom_thresholds_good(self):
        assert _classify(75.0, good=70.0, warning=50.0) == "good"

    def test_custom_thresholds_warning(self):
        assert _classify(55.0, good=70.0, warning=50.0) == "warning"

    def test_custom_thresholds_bad(self):
        assert _classify(40.0, good=70.0, warning=50.0) == "bad"

    def test_boundary_at_good_threshold(self):
        assert _classify(80.0, good=80.0, warning=60.0) == "good"

    def test_boundary_at_warning_threshold(self):
        assert _classify(60.0, good=80.0, warning=60.0) == "warning"

    def test_just_below_warning(self):
        assert _classify(59.9, good=80.0, warning=60.0) == "bad"


# ---------------------------------------------------------------------------
# HTTP endpoint tests
# ---------------------------------------------------------------------------

async def test_health():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


async def test_posture_unknown_when_score_is_zero():
    """score=0 in shared state → endpoint returns unknown."""
    with _lock:
        _latest.update({"posture": "unknown", "score": 0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture")

    assert r.status_code == 200
    data = r.json()
    assert data["posture"] == "unknown"


async def test_posture_good():
    with _lock:
        _latest.update({"posture": None, "score": 90.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=80&threshold_warning=60")

    assert r.json()["posture"] == "good"
    assert r.json()["score"] == 90.0


async def test_posture_warning():
    with _lock:
        _latest.update({"posture": None, "score": 70.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=80&threshold_warning=60")

    assert r.json()["posture"] == "warning"


async def test_posture_bad():
    with _lock:
        _latest.update({"posture": None, "score": 40.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=80&threshold_warning=60")

    assert r.json()["posture"] == "bad"


async def test_posture_camera_error():
    with _lock:
        _latest.update({"posture": "unknown", "score": 0, "error": "Camera not available"})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture")

    data = r.json()
    assert data["posture"] == "unknown"
    assert "error" in data


async def test_posture_custom_thresholds():
    """Custom thresholds via query params should be respected."""
    with _lock:
        _latest.update({"posture": None, "score": 75.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        # With default thresholds (80/60), 75 is warning
        r_default = await client.get("/posture")
        # With looser threshold (70/50), 75 is good
        r_custom = await client.get("/posture?threshold_good=70&threshold_warning=50")

    assert r_default.json()["posture"] == "warning"
    assert r_custom.json()["posture"] == "good"


# ---------------------------------------------------------------------------
# WebSocket integration tests
# ---------------------------------------------------------------------------

class TestWebSocketPostureStream:
    """
    Integration tests for /ws/posture.
    Uses starlette's synchronous TestClient (no asyncio needed).
    The server is the real FastAPI app — no mocking.
    """

    def test_ws_receives_good_posture(self):
        with _lock:
            _latest.update({"posture": None, "score": 85.0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture?threshold_good=80&threshold_warning=60") as ws:
            data = ws.receive_json()

        assert data["posture"] == "good"
        assert data["score"] == 85.0

    def test_ws_receives_warning_posture(self):
        with _lock:
            _latest.update({"posture": None, "score": 70.0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture?threshold_good=80&threshold_warning=60") as ws:
            data = ws.receive_json()

        assert data["posture"] == "warning"

    def test_ws_receives_bad_posture(self):
        with _lock:
            _latest.update({"posture": None, "score": 40.0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture?threshold_good=80&threshold_warning=60") as ws:
            data = ws.receive_json()

        assert data["posture"] == "bad"

    def test_ws_unknown_when_score_zero(self):
        with _lock:
            _latest.update({"posture": "unknown", "score": 0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture") as ws:
            data = ws.receive_json()

        assert data["posture"] == "unknown"

    def test_ws_error_propagated(self):
        with _lock:
            _latest.update({"posture": "unknown", "score": 0, "error": "Camera not available"})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture") as ws:
            data = ws.receive_json()

        assert data["posture"] == "unknown"
        assert "error" in data

    def test_ws_custom_thresholds(self):
        """Same score classified differently depending on query-param thresholds."""
        with _lock:
            _latest.update({"posture": None, "score": 75.0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture?threshold_good=70&threshold_warning=50") as ws:
            data_loose = ws.receive_json()

        with client.websocket_connect("/ws/posture?threshold_good=80&threshold_warning=60") as ws:
            data_strict = ws.receive_json()

        assert data_loose["posture"] == "good"
        assert data_strict["posture"] == "warning"

    def test_ws_multiple_messages(self):
        """Client can receive more than one frame from the stream."""
        with _lock:
            _latest.update({"posture": None, "score": 90.0, "error": None})

        client = TestClient(app)
        with client.websocket_connect("/ws/posture") as ws:
            first  = ws.receive_json()
            second = ws.receive_json()

        assert first["posture"] == second["posture"]
