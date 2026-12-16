import os
import threading

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool

MAX_BYTES = int(os.environ.get("OCR_MAX_BYTES", 25 * 1024 * 1024))


def flatten(image: np.ndarray) -> np.ndarray:
    if image.ndim == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    if image.shape[2] == 4:
        alpha = image[:, :, 3:4].astype(np.float32) / 255
        white = np.full_like(image[:, :, :3], 255, dtype=np.float32)
        return (image[:, :, :3] * alpha + white * (1 - alpha)).astype(np.uint8)
    return image


def create_app(engine, max_bytes: int = MAX_BYTES) -> FastAPI:
    lock = threading.Lock()
    app = FastAPI()

    def recognise(image: np.ndarray):
        with lock:
            results = engine.predict(image)
        lines = []
        for result in results:
            for text, score in zip(result["rec_texts"], result["rec_scores"]):
                if text.strip():
                    lines.append({"text": text, "confidence": float(score)})
        return lines

    app.state.recognise = recognise

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/ocr")
    async def ocr(request: Request):
        declared = request.headers.get("content-length")
        if declared is not None:
            if not declared.isascii() or not declared.isdigit() or len(declared) > 15:
                raise HTTPException(400, "invalid content-length")
            if int(declared) > max_bytes:
                raise HTTPException(413, "image too large")
        chunks = []
        received = 0
        async for chunk in request.stream():
            received += len(chunk)
            if received > max_bytes:
                raise HTTPException(413, "image too large")
            chunks.append(chunk)
        body = b"".join(chunks)
        if not body:
            raise HTTPException(400, "empty body")
        image = cv2.imdecode(np.frombuffer(body, np.uint8), cv2.IMREAD_UNCHANGED)
        if image is None:
            raise HTTPException(415, "not a readable image")
        lines = await run_in_threadpool(recognise, flatten(image))
        return {"text": "\n".join(line["text"] for line in lines), "lines": lines}

    return app
