import os
import threading

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from paddleocr import PaddleOCR

MAX_BYTES = int(os.environ.get("OCR_MAX_BYTES", 25 * 1024 * 1024))

engine = PaddleOCR(
    text_detection_model_name="PP-OCRv5_mobile_det",
    text_recognition_model_name="PP-OCRv5_mobile_rec",
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False,
    text_det_limit_type="max",
    text_det_limit_side_len=1600,
    enable_mkldnn=False,
)
engine_lock = threading.Lock()

app = FastAPI()


def flatten(image: np.ndarray) -> np.ndarray:
    if image.ndim == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    if image.shape[2] == 4:
        alpha = image[:, :, 3:4].astype(np.float32) / 255
        white = np.full_like(image[:, :, :3], 255, dtype=np.float32)
        return (image[:, :, :3] * alpha + white * (1 - alpha)).astype(np.uint8)
    return image


def recognise(image: np.ndarray):
    with engine_lock:
        results = engine.predict(image)
    lines = []
    for result in results:
        for text, score in zip(result["rec_texts"], result["rec_scores"]):
            if text.strip():
                lines.append({"text": text, "confidence": float(score)})
    return lines


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/ocr")
async def ocr(request: Request):
    declared = request.headers.get("content-length")
    if declared and int(declared) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    body = await request.body()
    if not body:
        raise HTTPException(400, "empty body")
    if len(body) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    image = cv2.imdecode(np.frombuffer(body, np.uint8), cv2.IMREAD_UNCHANGED)
    if image is None:
        raise HTTPException(415, "not a readable image")
    image = flatten(image)
    lines = await run_in_threadpool(recognise, image)
    return {"text": "\n".join(line["text"] for line in lines), "lines": lines}
