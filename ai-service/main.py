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
_latest: dict = {"posture": "unknown", "score": 0}
_running = True
_capture_thread: threading.Thread | None = None


# ---------------------------------------------------------------------------
# Geometry – frontal-camera posture score
# ---------------------------------------------------------------------------

def _frontal_score(lm) -> float | None:
    """
    Returns a posture score 0-100 suited for a front-facing camera.

    Metrics (all in MediaPipe normalised coords [0, 1]):
      1. Head height (70 %) – nose Y relative to shoulder midpoint,
         normalised by shoulder width. Detects looking-down / forward lean.
      2. Shoulder symmetry (30 %) – left/right shoulder height difference,
         normalised by shoulder width. Detects lateral tilt.
    """
    nose       = (lm[0].x,  lm[0].y)
    l_shoulder = (lm[11].x, lm[11].y)
    r_shoulder = (lm[12].x, lm[12].y)

    shoulder_width = abs(l_shoulder[0] - r_shoulder[0])
    if shoulder_width < 0.05:   # person too far / landmarks unreliable
        return None

    shoulder_mid_y = (l_shoulder[1] + r_shoulder[1]) / 2.0

    # 1. Head height: positive when nose is above shoulder line (y axis is inverted)
    head_ratio = (shoulder_mid_y - nose[1]) / shoulder_width
    # Upright ~0.5-1.2; looking-down / slouching ~0-0.2
    head_score = min(1.0, max(0.0, (head_ratio - 0.1) / 0.6))

    # 2. Shoulder tilt: 0 = level, increases with lean
    tilt_ratio = abs(l_shoulder[1] - r_shoulder[1]) / shoulder_width
    # Level ~0; bad tilt ~0.25+
    tilt_score = min(1.0, max(0.0, 1.0 - tilt_ratio / 0.20))

    return round((0.70 * head_score + 0.30 * tilt_score) * 100)


def _classify(score: float, good: float = 80.0, warning: float = 60.0) -> str:
    if score >= good:
        return "good"
    if score >= warning:
        return "warning"
    return "bad"


# ---------------------------------------------------------------------------
# Background capture loop
# ---------------------------------------------------------------------------

def _capture_loop() -> None:
    if not os.path.exists(MODEL_PATH):
        with _lock:
            _latest.update({
                "posture": "unknown", "score": 0,
                "error": f"Model not found: {MODEL_PATH}. Run: bash scripts/setup-ai-service.sh",
            })
        return

    options = mp_vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=MODEL_PATH),
        running_mode=mp_vision.RunningMode.IMAGE,
    )
    cap = cv2.VideoCapture(int(os.getenv("WEBCAM_INDEX", "0")))

    try:
        with mp_vision.PoseLandmarker.create_from_options(options) as landmarker:
            while _running:
                ret, frame = cap.read()
                if not ret:
                    with _lock:
                        _latest.update({"posture": "unknown", "score": 0, "error": "Camera not available"})
                    time.sleep(1)
                    continue

                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                result = landmarker.detect(mp_image)

                if not result.pose_landmarks:
                    with _lock:
                        _latest.update({"posture": "unknown", "score": 0, "error": None})
                    continue

                lm = result.pose_landmarks[0]

                # Landmarks used: 0=nose, 11=left_shoulder, 12=right_shoulder
                score = _frontal_score(lm)
                if score is None:
                    with _lock:
                        _latest.update({"posture": "unknown", "score": 0, "error": None})
                    continue

                with _lock:
                    _latest.update({"posture": None, "score": score, "error": None})
    finally:
        cap.release()


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def startup() -> None:
    global _capture_thread
    _capture_thread = threading.Thread(target=_capture_loop, daemon=False)
    _capture_thread.start()


@app.on_event("shutdown")
async def shutdown() -> None:
    global _running, _capture_thread
    _running = False
    if _capture_thread is not None:
        _capture_thread.join(timeout=3)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/posture")
async def get_posture(
    threshold_good: float = 80.0,
    threshold_warning: float = 60.0,
):
    with _lock:
        result = dict(_latest)

    score = result.get("score", 0)

    if result.get("error"):
        return {"posture": "unknown", "score": 0, "error": result["error"]}

    if score == 0:
        return {"posture": "unknown", "score": 0}

    result["posture"] = _classify(score, threshold_good, threshold_warning)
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
    threshold_good: float = 80.0,
    threshold_warning: float = 60.0,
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

            score = result.get("score", 0)

            if result.get("error"):
                payload = {"posture": "unknown", "score": 0, "error": result["error"]}
            elif score == 0:
                payload = {"posture": "unknown", "score": 0}
            else:
                payload = {
                    "posture": _classify(score, threshold_good, threshold_warning),
                    "score": score,
                }

            await ws.send_json(payload)
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
