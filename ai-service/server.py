"""
Entry point for the PyInstaller build.
Import app directly so PyInstaller can trace all dependencies statically.
"""

import multiprocessing

import uvicorn
from main import app  # noqa: F401 – ensures PyInstaller bundles main.py


def main() -> None:
    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8000,
        log_level="warning",
    )


if __name__ == "__main__":
    multiprocessing.freeze_support()  # required for --onefile on Windows
    main()
