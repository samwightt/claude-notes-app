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
)
engine_lock = threading.Lock()

app = FastAPI()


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
    body = await request.body()
    if not body:
        raise HTTPException(400, "empty body")
    if len(body) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    image = cv2.imdecode(np.frombuffer(body, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(415, "not a readable image")
    lines = await run_in_threadpool(recognise, image)
    return {"text": "\n".join(line["text"] for line in lines), "lines": lines}
