"""
Reproducible LayoutLMv3 fine-tuning script on CORD (nielsr/cord-layoutlmv3).

Trained on Kaggle GPU (800 train / 100 validation / 100 test) and uploaded to
Hugging Face Hub as: Medhansh123/docuparse-layoutlmv3-cord
"""

import os
import numpy as np
from datasets import load_dataset
from seqeval.metrics import classification_report, f1_score
from transformers import (
    LayoutLMv3ForTokenClassification,
    LayoutLMv3Processor,
    Trainer,
    TrainingArguments,
    default_data_collator,
    set_seed,
)

DATASET_ID = "nielsr/cord-layoutlmv3"
BASE_MODEL = "microsoft/layoutlmv3-base"
SEED = 42


def main():
    set_seed(SEED)

    dataset = load_dataset(DATASET_ID)
    train_raw = dataset["train"]        # 800 receipts
    val_raw = dataset["validation"]     # 100 receipts
    test_raw = dataset["test"]          # 100 receipts

    label_list = train_raw.features["ner_tags"].feature.names
    id2label = {i: label for i, label in enumerate(label_list)}
    label2id = {label: i for i, label in enumerate(label_list)}

    processor = LayoutLMv3Processor.from_pretrained(BASE_MODEL, apply_ocr=False)

    def prepare_examples(examples):
        images = [img.convert("RGB") for img in examples["image"]]
        words = examples["tokens"]
        boxes = examples["bboxes"]
        word_labels = examples["ner_tags"]

        encoding = processor(
            images,
            words,
            boxes=boxes,
            word_labels=word_labels,
            truncation=True,
            padding="max_length",
            max_length=512,
        )
        return encoding

    column_names = train_raw.column_names
    train_ds = train_raw.map(prepare_examples, batched=True, remove_columns=column_names)
    val_ds = val_raw.map(prepare_examples, batched=True, remove_columns=column_names)
    test_ds = test_raw.map(prepare_examples, batched=True, remove_columns=column_names)

    model = LayoutLMv3ForTokenClassification.from_pretrained(
        BASE_MODEL,
        num_labels=len(label_list),
        id2label=id2label,
        label2id=label2id,
    )

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        predictions = np.argmax(logits, axis=2)

        true_predictions = [
            [id2label[p] for (p, l) in zip(prediction, label) if l != -100]
            for prediction, label in zip(predictions, labels)
        ]
        true_labels = [
            [id2label[l] for (p, l) in zip(prediction, label) if l != -100]
            for prediction, label in zip(predictions, labels)
        ]

        return {
            "f1": f1_score(true_labels, true_predictions),
            "macro_f1": f1_score(true_labels, true_predictions, average="macro"),
        }

    output_dir = os.environ.get("OUTPUT_DIR", "./cord_layoutlmv3_results")
    training_args = TrainingArguments(
        output_dir=output_dir,
        num_train_epochs=10,
        learning_rate=2e-5,
        per_device_train_batch_size=4,
        per_device_eval_batch_size=4,
        seed=SEED,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        greater_is_better=True,
        save_total_limit=2,
        logging_steps=50,
        remove_unused_columns=False,
        report_to="none",
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        processing_class=processor,
        data_collator=default_data_collator,
        compute_metrics=compute_metrics,
    )

    trainer.train()

    print("\n--- Evaluating Best Checkpoint on Test Split (100 receipts) ---")
    test_output = trainer.predict(test_ds)
    test_preds = np.argmax(test_output.predictions, axis=2)
    test_labels = test_output.label_ids

    true_predictions = [
        [id2label[p] for (p, l) in zip(pred, lbl) if l != -100]
        for pred, lbl in zip(test_preds, test_labels)
    ]
    true_labels = [
        [id2label[l] for (p, l) in zip(pred, lbl) if l != -100]
        for pred, lbl in zip(test_preds, test_labels)
    ]

    micro_f1 = f1_score(true_labels, true_predictions)
    macro_f1 = f1_score(true_labels, true_predictions, average="macro")
    print(f"Test Micro F1: {micro_f1:.4f}")
    print(f"Test Macro F1: {macro_f1:.4f}")
    print("\nPer-label Classification Report:")
    print(classification_report(true_labels, true_predictions, digits=4))

    hub_repo = os.environ.get("HF_HUB_REPO")
    if hub_repo:
        model.push_to_hub(hub_repo)
        processor.push_to_hub(hub_repo)


if __name__ == "__main__":
    main()
