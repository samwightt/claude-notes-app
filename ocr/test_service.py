import cv2
import numpy as np
from fastapi.testclient import TestClient

from service import create_app, flatten


class FakeEngine:
    def __init__(self, results):
        self.results = results
        self.seen = []

    def predict(self, image):
        self.seen.append(image)
        return self.results


def png(image):
    ok, encoded = cv2.imencode(".png", image)
    assert ok
    return encoded.tobytes()


def client(results=None, max_bytes=1024 * 1024):
    engine = FakeEngine(results if results is not None else [{"rec_texts": ["hello", " ", "world"], "rec_scores": [0.9, 0.5, 0.8]}])
    return TestClient(create_app(engine, max_bytes)), engine


def test_health():
    assert client()[0].get("/health").json() == {"ok": True}


def test_returns_text_lines_and_drops_blank_ones():
    c, _ = client()
    res = c.post("/ocr", content=png(np.zeros((8, 8, 3), np.uint8)))
    assert res.status_code == 200
    assert res.json()["text"] == "hello\nworld"
    assert res.json()["lines"] == [
        {"text": "hello", "confidence": 0.9},
        {"text": "world", "confidence": 0.8},
    ]


def test_no_text_gives_empty_result():
    c, _ = client(results=[{"rec_texts": [], "rec_scores": []}])
    res = c.post("/ocr", content=png(np.zeros((8, 8, 3), np.uint8)))
    assert res.json() == {"text": "", "lines": []}


def test_rejects_empty_body():
    assert client()[0].post("/ocr", content=b"").status_code == 400


def test_rejects_non_image():
    assert client()[0].post("/ocr", content=b"not an image").status_code == 415


def test_rejects_oversized_body():
    c, engine = client(max_bytes=10)
    assert c.post("/ocr", content=b"x" * 11).status_code == 413
    assert engine.seen == []


def test_transparent_png_is_composited_on_white_before_recognition():
    c, engine = client()
    rgba = np.zeros((4, 4, 4), np.uint8)
    c.post("/ocr", content=png(rgba))
    assert engine.seen[0].shape == (4, 4, 3)
    assert (engine.seen[0] == 255).all()


def test_flatten_converts_grayscale_and_keeps_opaque_color():
    assert flatten(np.zeros((2, 2), np.uint8)).shape == (2, 2, 3)
    color = np.full((2, 2, 3), 7, np.uint8)
    assert flatten(color) is color


def test_flatten_blends_partial_alpha():
    rgba = np.zeros((1, 1, 4), np.uint8)
    rgba[0, 0, 3] = 128
    assert 125 <= flatten(rgba)[0, 0, 0] <= 129


def test_rejects_malformed_content_length():
    c, engine = client()
    for bad in ["abc", "-5", "1.5", "", "9" * 5000]:
        res = c.post("/ocr", content=b"x", headers={"content-length": bad})
        assert res.status_code == 400, bad
    assert engine.seen == []


def test_rejects_oversized_chunked_body_without_content_length():
    c, engine = client(max_bytes=10)

    def chunks():
        yield b"x" * 6
        yield b"x" * 6

    res = c.post("/ocr", content=chunks())
    assert res.status_code == 413
    assert engine.seen == []


def test_accepts_chunked_body_within_limit():
    c, engine = client()
    data = png(np.zeros((8, 8, 3), np.uint8))

    def chunks():
        yield data[:10]
        yield data[10:]

    assert c.post("/ocr", content=chunks()).status_code == 200
    assert len(engine.seen) == 1
