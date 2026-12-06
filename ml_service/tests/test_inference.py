import json
import os
import sys

os.environ["SKIP_MODEL_LOAD"] = "1"
ML_SERVICE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ML_SERVICE_DIR not in sys.path:
    sys.path.insert(0, ML_SERVICE_DIR)

from inference import (
    aggregate_entities_to_fields,
    decode_token_predictions,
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
