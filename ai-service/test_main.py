"""
Unit and integration tests for the PosturePomodoro AI service.

Run with:
    pip install pytest anyio[asyncio] httpx
    pytest ai-service/test_main.py -v
"""

import math
import pytest
from httpx import AsyncClient, ASGITransport

from main import app, _angle, _classify, _latest, _lock

pytestmark = pytest.mark.anyio


# ---------------------------------------------------------------------------
# Pure function tests — no server needed
# ---------------------------------------------------------------------------

class TestAngle:
    def test_straight_spine(self):
        """Nose directly above shoulder above hip → ~180°."""
        nose = [0.0, 0.0]
        shoulder = [0.0, 10.0]
        hip = [0.0, 20.0]
        result = _angle(nose, shoulder, hip)
        assert result > 170

    def test_slouched_forward(self):
        """Nose shifted forward relative to shoulder → smaller angle."""
        nose = [5.0, 0.0]
        shoulder = [0.0, 10.0]
        hip = [0.0, 20.0]
        result = _angle(nose, shoulder, hip)
        assert result < 170

    def test_symmetry(self):
        """Angle a-b-c should equal angle c-b-a."""
        a = [1.0, 2.0]
        b = [0.0, 0.0]
        c = [3.0, 1.0]
        assert math.isclose(_angle(a, b, c), _angle(c, b, a), abs_tol=1e-6)

    def test_output_range(self):
        """Result should always be in [0, 180]."""
        cases = [
            ([0, 0], [1, 1], [2, 0]),
            ([0, 0], [0, 5], [5, 5]),
            ([10, 0], [5, 5], [0, 0]),
        ]
        for a, b, c in cases:
            result = _angle(a, b, c)
            assert 0 <= result <= 180, f"Out of range: {result}"


class TestClassify:
    def test_good_posture(self):
        assert _classify(175.0) == "good"
        assert _classify(170.0) == "good"

    def test_warning_posture(self):
        assert _classify(160.0) == "warning"
        assert _classify(150.0) == "warning"

    def test_bad_posture(self):
        assert _classify(149.9) == "bad"
        assert _classify(100.0) == "bad"

    def test_custom_thresholds(self):
        assert _classify(165.0, good=160.0, warning=140.0) == "good"
        assert _classify(145.0, good=160.0, warning=140.0) == "warning"
        assert _classify(130.0, good=160.0, warning=140.0) == "bad"

    def test_boundary_good(self):
        assert _classify(170.0, good=170.0, warning=150.0) == "good"

    def test_boundary_warning(self):
        assert _classify(150.0, good=170.0, warning=150.0) == "warning"

    def test_just_below_warning(self):
        assert _classify(149.9, good=170.0, warning=150.0) == "bad"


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


async def test_posture_unknown_when_no_data():
    """With angle=0 in shared state, endpoint returns unknown."""
    with _lock:
        _latest.update({"posture": None, "angle": 0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture")

    assert r.status_code == 200
    data = r.json()
    assert data["posture"] == "unknown"
    assert data["angle"] == 0


async def test_posture_good():
    with _lock:
        _latest.update({"posture": None, "angle": 175.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=170&threshold_warning=150")

    assert r.json()["posture"] == "good"
    assert r.json()["angle"] == 175.0


async def test_posture_warning():
    with _lock:
        _latest.update({"posture": None, "angle": 160.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=170&threshold_warning=150")

    assert r.json()["posture"] == "warning"


async def test_posture_bad():
    with _lock:
        _latest.update({"posture": None, "angle": 140.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture?threshold_good=170&threshold_warning=150")

    assert r.json()["posture"] == "bad"


async def test_posture_camera_error():
    with _lock:
        _latest.update({"posture": "unknown", "angle": 0, "error": "Camera not available"})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        r = await client.get("/posture")

    data = r.json()
    assert data["posture"] == "unknown"
    assert "error" in data


async def test_posture_custom_thresholds():
    """Custom thresholds passed via query params should be respected."""
    with _lock:
        _latest.update({"posture": None, "angle": 165.0, "error": None})

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        # With default thresholds (170/150), 165° is warning
        r_default = await client.get("/posture")
        # With looser threshold (160/140), 165° is good
        r_custom = await client.get("/posture?threshold_good=160&threshold_warning=140")

    assert r_default.json()["posture"] == "warning"
    assert r_custom.json()["posture"] == "good"
