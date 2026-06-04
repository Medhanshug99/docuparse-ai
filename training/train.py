import os
import torch
from transformers import LayoutLMv3ForTokenClassification, LayoutLMv3Processor, Trainer, TrainingArguments
from dataset import get_multi_dataset
import numpy as np
import evaluate

def compute_metrics(p):
    metric = evaluate.load("seqeval")
    predictions, labels = p
    predictions = np.argmax(predictions, axis=2)

    true_predictions = [
        [str(p) for (p, l) in zip(prediction, label) if l != -100]
        for prediction, label in zip(predictions, labels)
    ]
    true_labels = [
        [str(l) for (p, l) in zip(prediction, label) if l != -100]
        for prediction, label in zip(predictions, labels)
    ]

    results = metric.compute(predictions=true_predictions, references=true_labels)
    return {
        "precision": results["overall_precision"],
        "recall": results["overall_recall"],
        "f1": results["overall_f1"],
        "accuracy": results["overall_accuracy"],
    }

def train_model():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Starting training on {device}...")
    
    if device.type != "cuda":
        print("WARNING: CUDA is not available. Training on CPU will be extremely slow!")

    print("Loading LayoutLMv3 processor and model...")
    processor = LayoutLMv3Processor.from_pretrained("microsoft/layoutlmv3-base", apply_ocr=False)
    
    model = LayoutLMv3ForTokenClassification.from_pretrained(
        "microsoft/layoutlmv3-base", 
        num_labels=10 
    )
    
    print("Preparing Datasets (FUNSD, DocVQA, CORD)...")
    train_dataset = get_multi_dataset(processor, max_length=512, limit_per_dataset=5)
    
    train_size = int(0.8 * len(train_dataset))
    eval_size = len(train_dataset) - train_size
    train_ds, eval_ds = torch.utils.data.random_split(train_dataset, [train_size, eval_size])
    
    training_args = TrainingArguments(
        output_dir="./results",
        max_steps=2,               
        per_device_train_batch_size=2,
        per_device_eval_batch_size=2,
        learning_rate=1e-5,
        eval_strategy="steps",
        eval_steps=1,
        save_steps=1,
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        remove_unused_columns=False, 
        report_to="none" 
    )
    
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        compute_metrics=compute_metrics
    )
    
    print("Training started...")
    trainer.train()
    
    save_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "ml_service", "model_weights")
    os.makedirs(save_path, exist_ok=True)
    
    print(f"Saving final trained model to {save_path}...")
    model.save_pretrained(save_path)
    processor.save_pretrained(save_path)
    print("Training pipeline completed and artifacts exported.")

if __name__ == "__main__":
    train_model()
