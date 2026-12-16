from paddleocr import PaddleOCR

from service import create_app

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

app = create_app(engine)
recognise = app.state.recognise
