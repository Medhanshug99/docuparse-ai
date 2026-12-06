"""
Reproduce TOTAL.TOTAL_PRICE exact-match accuracy on the CORD test split in two modes:
  1. GIVEN_WORDS: using CORD's ground-truth words and bounding boxes (predict_from_words)
  2. EASYOCR: full end-to-end pipeline from receipt images (predict)

Run on a GPU notebook (e.g. Kaggle):
  pip install -r ml_service/requirements.txt datasets
  python ml_service/evaluate_total_match.py
"""

import os
import re
import sys
import tempfile
from typing import List, Optional
from datasets import load_dataset

ML_SERVICE_DIR = os.path.dirname(os.path.abspath(__file__))
if ML_SERVICE_DIR not in sys.path:
    sys.path.insert(0, ML_SERVICE_DIR)

from inference import model_instance  # noqa: E402

DATASET_ID = "nielsr/cord-layoutlmv3"
TARGET_LABEL = "TOTAL.TOTAL_PRICE"


def digits_only(text: str) -> str:
    return re.sub(r"\D", "", str(text or ""))


def extract_gt_total(tokens: List[str], ner_tags: List[int], label_names: List[str]) -> Optional[str]:
    gt_tokens = []
    for tok, tag_id in zip(tokens, ner_tags):
        label = label_names[tag_id]
        clean = label[2:] if (label.startswith("B-") or label.startswith("I-")) else label
        if clean == TARGET_LABEL:
            gt_tokens.append(tok)
    if not gt_tokens:
        return None
    return digits_only(" ".join(gt_tokens))


def highest_conf_total_digits(entities: List[dict]) -> Optional[str]:
    candidates = [e for e in entities if e.get("label") == TARGET_LABEL]
    if not candidates:
        return None
    best = max(candidates, key=lambda e: float(e.get("confidence", 0.0)))
    return digits_only(best.get("value", ""))


def evaluate_mode(mode_name: str, test_ds, label_names: List[str], use_ocr: bool) -> None:
    total_with_gt = 0
    exact_matches = 0
    no_prediction = 0

    for example in test_ds:
        gt_digits = extract_gt_total(example["tokens"], example["ner_tags"], label_names)
        if not gt_digits:
            continue

        total_with_gt += 1
        image = example["image"].convert("RGB")

        if use_ocr:
            tmp_path = None
            try:
                with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
                    image.save(tmp.name)
                    tmp_path = tmp.name
                result = model_instance.predict(tmp_path)
            finally:
                if tmp_path and os.path.exists(tmp_path):
                    os.unlink(tmp_path)
        else:
            result = model_instance.predict_from_words(
                image=image,
                words=example["tokens"],
                boxes=example["bboxes"],
            )

        pred_digits = highest_conf_total_digits(result.get("entities", []))
        if pred_digits is None:
            no_prediction += 1
        elif pred_digits == gt_digits:
            exact_matches += 1

    pct = (100.0 * exact_matches / total_with_gt) if total_with_gt > 0 else 0.0
    print(
        f"{mode_name}: receipts {total_with_gt}, "
        f"total exact match {exact_matches}/{total_with_gt} = {pct:.1f}%, "
        f"no prediction {no_prediction}"
    )


def main() -> None:
    if not model_instance.is_loaded:
        raise RuntimeError(f"Model not loaded: {model_instance.load_error}")

    test_ds = load_dataset(DATASET_ID, split="test")
    label_names = test_ds.features["ner_tags"].feature.names

    evaluate_mode("GIVEN_WORDS", test_ds, label_names, use_ocr=False)
    evaluate_mode("EASYOCR", test_ds, label_names, use_ocr=True)


if __name__ == "__main__":
    main()
