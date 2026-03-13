# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec for the PosturePomodoro AI service.
#
# Build with:
#   bash scripts/build-ai-service.sh
# or manually:
#   cd ai-service && ../.venv/bin/pyinstaller ai_service.spec --noconfirm

from PyInstaller.utils.hooks import (
    collect_data_files,
    collect_dynamic_libs,
    collect_submodules,
)

datas = [
    # Pose landmark model – must land next to the binary so MODEL_PATH resolves
    ("pose_landmarker_lite.task", "."),
    *collect_data_files("mediapipe"),
    *collect_data_files("cv2"),
]

binaries = [
    *collect_dynamic_libs("mediapipe"),
    *collect_dynamic_libs("cv2"),
]

hiddenimports = [
    *collect_submodules("mediapipe"),
    # uvicorn internals not discovered by static analysis
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.loops.asyncio",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.http.h11_impl",
    "uvicorn.protocols.websockets",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.protocols.websockets.websockets_impl",
    "uvicorn.protocols.websockets.wsproto_impl",
    "uvicorn.lifespan",
    "uvicorn.lifespan.off",
    "uvicorn.lifespan.on",
    # FastAPI / Starlette
    "fastapi",
    "starlette",
    "anyio",
    "anyio._backends._asyncio",
    "sniffio",
    "h11",
    "websockets",
    "websockets.legacy",
    "websockets.legacy.server",
]

a = Analysis(
    ["server.py"],
    pathex=["."],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    # Trim unused heavy packages to keep binary smaller
    excludes=["tkinter", "matplotlib", "scipy", "pandas", "IPython", "jupyter"],
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="ai-service",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,   # UPX can break native libs (cv2/mediapipe); keep off
    console=True,
    disable_windowed_traceback=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
