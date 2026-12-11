import json
import os
import sys
from types import SimpleNamespace
from PIL import Image
import torch

os.environ["SKIP_MODEL_LOAD"] = "1"
ML_SERVICE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ML_SERVICE_DIR not in sys.path:
    sys.path.insert(0, ML_SERVICE_DIR)

from inference import (
    DocumentExtractorModel,
    aggregate_entities_to_fields,
    decode_token_predictions,
    sort_words_reading_order,
    split_ocr_segment_to_words,
)


def test_decode_bio_entities_with_real_confidence():
    words = ["Iced", "Latte", "2", "$9.50", "Total", "$9.50"]
    # Subword/special token alignment: None = CLS/SEP
    word_ids = [None, 0, 1, 2, 3, 4, 5, None]
    id2label = {
        0: "O",
        1: "B-MENU.NM",
        2: "I-MENU.NM",
        3: "B-MENU.CNT",
        4: "B-MENU.PRICE",
        5: "B-TOTAL.TOTAL_PRICE",
    }
    pred_ids = [0, 1, 2, 3, 4, 0, 5, 0]
    token_probs = [0.99, 0.90, 0.80, 0.88, 0.92, 0.95, 0.96, 0.99]

    entities = decode_token_predictions(words, word_ids, pred_ids, token_probs, id2label)

    assert len(entities) == 4
    assert entities[0] == {"label": "MENU.NM", "value": "Iced Latte", "confidence": 0.85}
    assert entities[1] == {"label": "MENU.CNT", "value": "2", "confidence": 0.88}
    assert entities[2] == {"label": "MENU.PRICE", "value": "$9.50", "confidence": 0.92}
    assert entities[3] == {"label": "TOTAL.TOTAL_PRICE", "value": "$9.50", "confidence": 0.96}


def test_word_split_into_three_subtokens_yields_one_entity():
    words = ["Cappuccino"]
    # Single word (word_id=0) split into 3 sub-tokens, all predicting B-MENU.NM
    word_ids = [None, 0, 0, 0, None]
    id2label = {0: "O", 1: "B-MENU.NM"}
    pred_ids = [0, 1, 1, 1, 0]
    token_probs = [0.99, 0.90, 0.80, 0.70, 0.99]

    entities = decode_token_predictions(words, word_ids, pred_ids, token_probs, id2label)

    assert len(entities) == 1
    assert entities[0] == {"label": "MENU.NM", "value": "Cappuccino", "confidence": 0.8}


def test_decode_plain_labels_without_bio_prefix():
    words = ["Sub", "Total", "10.00"]
    word_ids = [None, 0, 1, 2, None]
    id2label = {0: "O", 1: "SUB_TOTAL.SUBTOTAL_PRICE"}
    pred_ids = [0, 0, 0, 1, 0]
    token_probs = [0.9, 0.9, 0.9, 0.875, 0.9]

    entities = decode_token_predictions(words, word_ids, pred_ids, token_probs, id2label)
    assert entities == [
        {"label": "SUB_TOTAL.SUBTOTAL_PRICE", "value": "10.00", "confidence": 0.875}
    ]


def test_aggregate_entities_to_fields():
    entities = [
        {"label": "MENU.NM", "value": "Coffee", "confidence": 0.90},
        {"label": "MENU.NM", "value": "Bagel", "confidence": 0.80},
        {"label": "TOTAL.TOTAL_PRICE", "value": "12.00", "confidence": 0.94},
    ]
    fields = aggregate_entities_to_fields(entities)

    assert fields["MENU.NM"]["value"] == ["Coffee", "Bagel"]
    assert fields["MENU.NM"]["confidence"] == 0.85
    assert fields["TOTAL.TOTAL_PRICE"]["value"] == "12.00"
    assert fields["TOTAL.TOTAL_PRICE"]["confidence"] == 0.94


def test_cord_mapping_config():
    mapping_path = os.path.abspath(
        os.path.join(ML_SERVICE_DIR, "..", "shared", "cord_mapping.json")
    )
    with open(mapping_path, "r", encoding="utf-8") as f:
        mapping = json.load(f)

    assert mapping["field_map"]["TOTAL.TOTAL_PRICE"] == "total_amount"
    assert mapping["field_map"]["SUB_TOTAL.SUBTOTAL_PRICE"] == "subtotal"
    assert mapping["field_map"]["SUB_TOTAL.TAX_PRICE"] == "tax"
    assert mapping["field_map"]["SUB_TOTAL.DISCOUNT_PRICE"] == "discount"
    assert mapping["line_item_labels"]["MENU.NM"] == "description"
    assert mapping["line_item_labels"]["MENU.CNT"] == "quantity"
    assert mapping["line_item_labels"]["MENU.PRICE"] == "line_total"


def test_split_ocr_segment_to_words_proportional_boxes():
    # Segment "AB CDEF" (2 + 4 = 6 chars) spanning x=[0, 600], y=[100, 150] on 1000x1000 image
    bbox = [[0, 100], [600, 100], [600, 150], [0, 150]]
    words, boxes = split_ocr_segment_to_words("AB CDEF", bbox, width=1000, height=1000)

    assert words == ["AB", "CDEF"]
    assert boxes == [
        [0, 100, 200, 150],
        [200, 100, 600, 150],
    ]


def test_sort_words_reading_order_groups_lines_by_y_overlap():
    # Line 1 has slight vertical jitter (y=100..140 and y=106..144) and reversed x order.
    # Line 2 is below at y=200..240.
    words = ["$9.50", "Total", "Latte", "Iced"]
    boxes = [
        [500, 200, 650, 240],  # "$9.50" (line 2, right)
        [100, 205, 220, 242],  # "Total" (line 2, left)
        [250, 106, 400, 144],  # "Latte" (line 1, right)
        [100, 100, 220, 140],  # "Iced"  (line 1, left)
    ]

    sorted_words, sorted_boxes = sort_words_reading_order(words, boxes)
    assert sorted_words == ["Iced", "Latte", "Total", "$9.50"]
    assert sorted_boxes[0][0] == 100 and sorted_boxes[1][0] == 250


def test_predict_from_words_with_fake_model_and_chunking():
    class FakeEncoding(dict):
        def __init__(self, word_ids_list):
            super().__init__(input_ids=torch.zeros((1, len(word_ids_list)), dtype=torch.long))
            self._word_ids = word_ids_list

        def word_ids(self):
            return self._word_ids

    class FakeTokenizer:
        def __call__(self, words, boxes=None, add_special_tokens=False):
            if not isinstance(words, list):
                raise ValueError("Words must be of type List[str]")
            if not isinstance(boxes, list) or len(boxes) != len(words):
                raise ValueError("Boxes must be a list matching words length")
            # Pretend each word takes 300 sub-tokens so 2 words require 2 windows (>510)
            word_ids_list = []
            for idx in range(len(words)):
                word_ids_list.extend([idx] * 300)
            return FakeEncoding(word_ids_list)

    class FakeProcessor:
        tokenizer = FakeTokenizer()

        def __call__(self, image, words, boxes, return_tensors, truncation, padding, max_length):
            # 1 token per word in this chunk
            return FakeEncoding([None] + list(range(len(words))) + [None])

    class FakeModel:
        config = SimpleNamespace(id2label={0: "O", 1: "B-TOTAL.TOTAL_PRICE"})

        def __call__(self, **kwargs):
            seq_len = kwargs["input_ids"].shape[1]
            logits = torch.zeros((1, seq_len, 2), dtype=torch.float32)
            # Predict class 0 ("O") on first chunk, class 1 ("B-TOTAL.TOTAL_PRICE") if word is "$12.00"
            logits[0, :, 0] = 5.0
            if getattr(self, "call_count", 0) == 1:
                logits[0, 1, 0] = 0.0
                logits[0, 1, 1] = 5.0
            self.call_count = getattr(self, "call_count", 0) + 1
            return SimpleNamespace(logits=logits)

    extractor = DocumentExtractorModel()
    extractor.is_loaded = True
    extractor.processor = FakeProcessor()
    extractor.model = FakeModel()

    img = Image.new("RGB", (100, 100), color="white")
    result = extractor.predict_from_words(
        img,
        words=["Header", "$12.00"],
        boxes=[[10, 10, 50, 20], [10, 900, 50, 920]],
    )

    assert len(result["entities"]) == 1
    assert result["entities"][0]["label"] == "TOTAL.TOTAL_PRICE"
    assert result["entities"][0]["value"] == "$12.00"
    assert result["fields"]["TOTAL.TOTAL_PRICE"]["value"] == "$12.00"
    assert result["fields"]["TOTAL.TOTAL_PRICE"]["confidence"] > 0.98


def test_health_and_predict_when_model_load_fails_without_mock(monkeypatch):
    import base64
    import io
    import pytest
    from fastapi import HTTPException
    import app as ml_app

    monkeypatch.setenv("ALLOW_MOCK_INFERENCE", "0")
    monkeypatch.setenv("SKIP_MODEL_LOAD", "1")
    failing_instance = DocumentExtractorModel()
    monkeypatch.setattr(ml_app, "model_instance", failing_instance)

    resp = ml_app.health_check()
    assert resp.status_code == 503
    body = json.loads(resp.body.decode("utf-8"))
    assert body["status"] == "unhealthy"
    assert body["model_loaded"] is False
    assert body["mock_mode"] is False
    assert body["model_id"] == "Medhansh123/docuparse-layoutlmv3-cord"
    assert "device" in body

    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    with pytest.raises(HTTPException) as exc_info:
        ml_app.predict_document(ml_app.PredictRequest(image_base64=b64))
    assert exc_info.value.status_code == 503


def test_health_and_predict_with_allow_mock_inference(monkeypatch):
    import base64
    import io
    import app as ml_app

    monkeypatch.setenv("ALLOW_MOCK_INFERENCE", "1")
    monkeypatch.setenv("SKIP_MODEL_LOAD", "1")
    mock_instance = DocumentExtractorModel()
    monkeypatch.setattr(ml_app, "model_instance", mock_instance)

    health = ml_app.health_check()
    assert health["status"] == "ok"
    assert health["model_loaded"] is False
    assert health["mock_mode"] is True
    assert health["model_id"] == "Medhansh123/docuparse-layoutlmv3-cord"
    assert "device" in health

    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    res = ml_app.predict_document(ml_app.PredictRequest(image_base64=b64))
    assert res["success"] is True
    assert res["inference_mode"] == "mock"
    assert "TOTAL.TOTAL_PRICE" in res["data"]["fields"]
