# DocuParse AI — LayoutLMv3 CORD Training

This directory contains `train_cord.py`, which reproduces the fine-tuning of `microsoft/layoutlmv3-base` on the `nielsr/cord-layoutlmv3` receipt dataset (61 BIO/entity labels).

## Training Configuration
- **Dataset**: `nielsr/cord-layoutlmv3` (800 train / 100 validation / 100 test)
- **Base Model**: `microsoft/layoutlmv3-base`
- **Epochs**: 10 (best checkpoint selected by validation micro F1)
- **Learning Rate**: `2e-5`
- **Batch Size**: `4`
- **Seed**: `42`
- **Evaluation**: `seqeval` entity-level micro F1, macro F1, and per-label report

## Running on Kaggle / GPU
```bash
pip install -r requirements.txt
python train_cord.py
```

To push the trained model and processor to Hugging Face Hub after training:
```bash
export HF_HUB_REPO="Medhansh123/docuparse-layoutlmv3-cord"
huggingface-cli login
python train_cord.py
```

> **Note**: Training uses CORD's ground-truth words and bounding boxes (`apply_ocr=False`). In production inference, `ml_service` uses EasyOCR, so real-world accuracy on noisy scans or non-receipt invoices will be lower than the CORD test split score.
