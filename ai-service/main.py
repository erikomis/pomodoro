"""
PosturePomodoro – AI Service

Runs a background thread that continuously captures frames from the webcam
and analyses posture using MediaPipe Pose.

Endpoints:
  GET  /posture          – latest cached result (pull)
  GET  /health           – liveness check
  WS   /ws/posture       – push updates every second (preferred by the app)
"""

import asyncio
import math
import os
import threading
import time

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision as mp_vision
from mediapipe.tasks.python.core.base_options import BaseOptions
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

MODEL_PATH = os.path.join(os.path.dirname(__file__), "pose_landmarker_lite.task")

app = FastAPI(title="PosturePomodoro AI Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Shared state
# ---------------------------------------------------------------------------
_lock = threading.Lock()
_latest: dict = {"posture": "unknown", "angle": 0}
_running = True


# ---------------------------------------------------------------------------
# Geometry
# ---------------------------------------------------------------------------

def _angle(a: list, b: list, c: list) -> float:
    """Angle at point *b* formed by the segments b→a and b→c."""
    a, b, c = np.array(a), np.array(b), np.array(c)
    rad = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(a[1] - b[1], a[0] - b[0])
    deg = abs(math.degrees(rad))
    return 360 - deg if deg > 180 else deg


def _classify(angle: float, good: float = 170.0, warning: float = 150.0) -> str:
    if angle >= good:
        return "good"
    if angle >= warning:
        return "warning"
    return "bad"


# ---------------------------------------------------------------------------
# Background capture loop
# ---------------------------------------------------------------------------

def _capture_loop() -> None:
    if not os.path.exists(MODEL_PATH):
        with _lock:
            _latest.update({
                "posture": "unknown", "angle": 0,
                "error": f"Model not found: {MODEL_PATH}. Run: bash scripts/setup-ai-service.sh",
            })
        return

    options = mp_vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=MODEL_PATH),
        running_mode=mp_vision.RunningMode.IMAGE,
    )
    cap = cv2.VideoCapture(0)

    with mp_vision.PoseLandmarker.create_from_options(options) as landmarker:
        while _running:
            ret, frame = cap.read()
            if not ret:
                with _lock:
                    _latest.update({"posture": "unknown", "angle": 0, "error": "Camera not available"})
                time.sleep(1)
                continue

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = landmarker.detect(mp_image)

            if not result.pose_landmarks:
                with _lock:
                    _latest.update({"posture": "unknown", "angle": 0, "error": None})
                continue

            lm = result.pose_landmarks[0]
            h, w = frame.shape[:2]

            # Landmark indices: 0=nose, 11=left_shoulder, 23=left_hip
            nose       = [lm[0].x * w,  lm[0].y * h]
            l_shoulder = [lm[11].x * w, lm[11].y * h]
            l_hip      = [lm[23].x * w, lm[23].y * h]

            angle = _angle(nose, l_shoulder, l_hip)

            with _lock:
                _latest.update({"posture": None, "angle": round(angle, 1), "error": None})

    cap.release()


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def startup() -> None:
    t = threading.Thread(target=_capture_loop, daemon=True)
    t.start()


@app.on_event("shutdown")
async def shutdown() -> None:
    global _running
    _running = False


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/posture")
async def get_posture(
    threshold_good: float = 170.0,
    threshold_warning: float = 150.0,
):
    with _lock:
        result = dict(_latest)

    angle = result.get("angle", 0)

    if result.get("error"):
        return {"posture": "unknown", "angle": 0, "error": result["error"]}

    if angle == 0:
        return {"posture": "unknown", "angle": 0}

    result["posture"] = _classify(angle, threshold_good, threshold_warning)
    return result


@app.get("/health")
async def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# WebSocket endpoint — pushes posture data every second
# ---------------------------------------------------------------------------

@app.websocket("/ws/posture")
async def posture_stream(
    ws: WebSocket,
    threshold_good: float = 170.0,
    threshold_warning: float = 150.0,
):
    """
    Connect once; receive posture updates at ~1 Hz.
    Query params: threshold_good, threshold_warning (same as HTTP endpoint).
    """
    await ws.accept()
    try:
        while True:
            with _lock:
                result = dict(_latest)

            angle = result.get("angle", 0)

            if result.get("error"):
                payload = {"posture": "unknown", "angle": 0, "error": result["error"]}
            elif angle == 0:
                payload = {"posture": "unknown", "angle": 0}
            else:
                payload = {
                    "posture": _classify(angle, threshold_good, threshold_warning),
                    "angle": angle,
                }

            await ws.send_json(payload)
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
