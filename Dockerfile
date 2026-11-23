# Imagem única: a API e a interface web, na porta 8000. Funciona em x86_64 e ARM64 (Raspberry Pi 4/5 com SO 64 bits).
# Serve também para hospedar a API do site público (Render, Railway, um Space do Hugging Face...).

# 1. A interface (Next.js) vira um site estático em web/out
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# 2. A API em Python, servindo a interface
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 \
    WASTE_DB_PATH=/app/storage/detections.db

WORKDIR /app
COPY requirements.txt .
# PyTorch só de CPU primeiro: o do PyPI traz CUDA e passa de 2 GB. Para GPU NVIDIA, troque o índice
# (ex.: --build-arg TORCH_INDEX_URL=https://download.pytorch.org/whl/cu128)
ARG TORCH_INDEX_URL=https://download.pytorch.org/whl/cpu
RUN pip install --index-url "$TORCH_INDEX_URL" torch torchvision \
    && pip install -r requirements.txt \
    # Servidor não tem tela: o OpenCV headless dispensa a libGL do sistema (e o apt-get)
    && pip uninstall -y opencv-python \
    && pip install "opencv-python-headless>=4.9"

COPY . .
COPY --from=web /web/out ./web/out

EXPOSE 8000
# download_model.py não baixa de novo se o peso já está em models/ (volume)
CMD ["sh", "-c", "python scripts/download_model.py && uvicorn src.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
