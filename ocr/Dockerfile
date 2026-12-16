ARG PYTHON_VERSION=3.11
FROM python:${PYTHON_VERSION}-slim-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 libglib2.0-0 libgl1 \
    && rm -rf /var/lib/apt/lists/*

ENV PIP_NO_CACHE_DIR=1 \
    FLAGS_use_mkldnn=0 \
    FLAGS_enable_pir_api=0 \
    FLAGS_enable_pir_in_executor=0 \
    PYTHONUNBUFFERED=1 \
    PADDLE_PDX_CACHE_HOME=/models \
    PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True \
    LD_PRELOAD_AARCH64=/usr/lib/aarch64-linux-gnu/libgomp.so.1

WORKDIR /app

# PyPI has no linux/arm64 wheel for paddlepaddle; Paddle's own index does.
RUN pip install "paddlepaddle==3.3.1" --extra-index-url https://www.paddlepaddle.org.cn/packages/stable/cpu/

COPY requirements.txt requirements-base.txt ./
RUN pip install -r requirements.txt

COPY service.py server.py warmup.png entrypoint.sh ./

RUN useradd --system --no-create-home --uid 10001 ocr \
    && mkdir -p /models \
    && chown ocr:ocr /models
USER ocr

# Fetch the models now so the container never needs the internet to start.
RUN ./entrypoint.sh python -c "import server"

EXPOSE 8866
ENTRYPOINT ["./entrypoint.sh"]
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8866"]
