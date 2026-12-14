# Multi-stage slim Docker build for FastAPI + ONNX Runtime inference backend
FROM python:3.12-slim AS builder

WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements-backend.txt /build/requirements-backend.txt
RUN pip install --no-cache-dir --prefix=/install -r /build/requirements-backend.txt


FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    ONNX_MODEL_PATH=/app/backend/artifacts/resnet50_eurosat_calibrated.onnx \
    ARTIFACTS_DIR=/app/backend/artifacts

WORKDIR /app

COPY --from=builder /install /usr/local
COPY src /app/src
COPY configs /app/configs
COPY backend /app/backend

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health')" || exit 1

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
