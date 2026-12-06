"""
Evaluate the Hub LayoutLMv3-CORD model on the CORD test split (100 receipts).

Uses CORD's ground-truth words and bounding boxes (no OCR) to measure
entity-level micro F1, macro F1, and per-label seqeval metrics.

Run on Kaggle / GPU:
  pip install datasets seqeval transformers torch Pillow
  python ml_service/evaluate_cord.py
"""

import os
import torch
from datasets import load_dataset
from seqeval.metrics import classification_report, f1_score
from transformers import LayoutLMv3ForTokenClassification, LayoutLMv3Processor

MODEL_ID = os.environ.get("MODEL_ID", "Medhansh123/docuparse-layoutlmv3-cord")
DATASET_ID = "nielsr/cord-layoutlmv3"


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Loading model '{MODEL_ID}' on {device}...")

    processor = LayoutLMv3Processor.from_pretrained(MODEL_ID, apply_ocr=False)
    model = LayoutLMv3ForTokenClassification.from_pretrained(MODEL_ID).to(device)
    model.eval()

    test_ds = load_dataset(DATASET_ID, split="test")
    label_list = test_ds.features["ner_tags"].feature.names
    id2label = model.config.id2label

    true_labels = []
    true_predictions = []

    for example in test_ds:
        image = example["image"].convert("RGB")
        words = example["tokens"]
        boxes = example["bboxes"]
        word_labels = example["ner_tags"]

        encoding = processor(
            image,
            words,
            boxes=boxes,
            word_labels=word_labels,
            truncation=True,
            padding="max_length",
            max_length=512,
            return_tensors="pt",
        )

        labels = encoding.pop("labels").squeeze(0).tolist()
        encoding_dev = {k: v.to(device) for k, v in encoding.items()}

        with torch.inference_mode():
            logits = model(**encoding_dev).logits.squeeze(0)

        preds = logits.argmax(dim=-1).cpu().tolist()

        doc_true = []
        doc_pred = []
        for pred_id, lbl_id in zip(preds, labels):
            if lbl_id == -100:
                continue
            doc_true.append(label_list[lbl_id])
            pred_label = id2label.get(pred_id) or id2label.get(str(pred_id)) or "O"
            doc_pred.append(pred_label)

        true_labels.append(doc_true)
        true_predictions.append(doc_pred)

    micro_f1 = f1_score(true_labels, true_predictions)
    macro_f1 = f1_score(true_labels, true_predictions, average="macro")

    print(f"\nCORD Test Split ({len(test_ds)} receipts, ground-truth words/boxes)")
    print(f"Entity-level Micro F1: {micro_f1:.4f}")
    print(f"Entity-level Macro F1: {macro_f1:.4f}")
    print("\nPer-label Classification Report:")
    print(classification_report(true_labels, true_predictions, digits=4))


if __name__ == "__main__":
    main()
