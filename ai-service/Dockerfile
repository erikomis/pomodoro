FROM python:3.12-slim

WORKDIR /app

# System dependencies:
#   libgl1          – OpenGL (replaces deprecated libgl1-mesa-glx)
#   libglib2.0-0    – GLib (required by OpenCV)
#   libsm6          – X11 session management (OpenCV)
#   libxext6        – X11 extensions (OpenCV)
#   libxrender1     – X rendering extension
#   libv4l-dev      – Video4Linux (webcam access on Linux)
#   curl            – used by the healthcheck in docker-compose
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
    libv4l-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies first for better layer caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
