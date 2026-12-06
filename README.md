# 🤖 DocuParse AI

> **Intelligent Receipt & Document Data Extraction Platform** — Upload receipts (PDF, PNG, JPG), extract structured totals and line items with LayoutLMv3 + EasyOCR, and review/export in JSON or Excel.

[![CI](https://github.com/Medhanshug99/docuparse-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Medhanshug99/docuparse-ai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.x-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688.svg)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791.svg)](https://www.postgresql.org/)

---

## 📌 Architecture

```mermaid
flowchart LR
    U[React + Vite Frontend] -->|REST + JWT| B[Node.js / Express API]
    B -->|Enqueue Job| R[(Redis / BullMQ)]
    B -->|Store Metadata| PG[(PostgreSQL 15)]
    R -->|Consume| W[Document Worker]
    W -->|POST /predict base64| ML[FastAPI ML Service]
    ML -->|OCR| OCR[EasyOCR]
    ML -->|Token Classification| LM[LayoutLMv3-CORD\nHugging Face Hub]
    W -->|Save Fields & Line Items| PG
```

---

## 📊 Model Evaluation (CORD Test Split)

The ML service loads [`Medhansh123/docuparse-layoutlmv3-cord`](https://huggingface.co/Medhansh123/docuparse-layoutlmv3-cord) (`microsoft/layoutlmv3-base` fine-tuned on `nielsr/cord-layoutlmv3`, 61 CORD labels) from the Hugging Face Hub.

| Metric | Score | Details |
|---|---|---|
| **Entity-level Micro F1** | **0.946** | CORD test split (100 receipts), single run, `seqeval` |
| **Entity-level Macro F1** | **0.735** | CORD test split (100 receipts), single run, `seqeval` |

> **Important**: These scores are measured on CORD's **given ground-truth words and bounding boxes** (no OCR), reproduced via [`ml_service/evaluate_cord.py`](ml_service/evaluate_cord.py) and [`training/train_cord.py`](training/train_cord.py).

---

## ⚠️ Honest Limitations

- **Receipts only**: The model is fine-tuned on CORD receipts (`nielsr/cord-layoutlmv3`), not general B2B invoices.
- **No merchant or invoice ID extraction**: This model does **not** predict `vendor_name`, `invoice_number`, `invoice_date`, or `due_date`. Those fields are not fabricated.
- **OCR impact in production**: End-to-end inference uses **EasyOCR** to detect words and bounding boxes, so real-world accuracy on noisy scans or skewed photos is lower than the CORD test split score above.
- **Rare labels**: Macro F1 (`0.735`) is noticeably lower than micro F1 (`0.946`) because rare CORD labels have few training examples.
- **Single-page PDFs**: PDF uploads are converted to an image using `pypdfium2` on the first page only.

---

## 🧱 Tech Stack

- **Frontend**: React 19, Vite 8, TailwindCSS 3, TanStack Query v5, React Router v7, Axios, SheetJS (`xlsx`)
- **Backend**: Node.js, Express 5, Knex.js, PostgreSQL 15, BullMQ, Redis 7, JWT + Bcrypt, Multer, Zod
- **ML Service**: FastAPI, PyTorch, Hugging Face Transformers (`LayoutLMv3ForTokenClassification`), EasyOCR, `pypdfium2`

---

## 🚀 Getting Started

### Prerequisites
- [Node.js 20+](https://nodejs.org/) (CI uses Node 22)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Python 3.10+](https://www.python.org/) (if running `ml_service` outside Docker)

### 1. Clone & Start Infrastructure
```bash
git clone https://github.com/Medhanshug99/docuparse-ai.git
cd docuparse-ai
docker-compose up -d
```
This starts:
- PostgreSQL on `localhost:5433`
- Redis on `localhost:6379`
- ML Inference Service on `localhost:8000` (downloads `Medhansh123/docuparse-layoutlmv3-cord` from Hugging Face Hub on first start)

### 2. Configure & Start the Backend
```bash
cd backend
cp .env.example .env
npm install
npx knex migrate:latest
npm run dev
# Backend running on http://localhost:4000
```

### 3. Start the Frontend
```bash
cd frontend
npm install
npm run dev
# Frontend running on http://localhost:5174
```

---

## 🧪 Tests

- **Backend unit tests** (mocked DB/Redis): `npm test --workspace=backend`
- **ML unit tests** (offline, `SKIP_MODEL_LOAD=1`): `SKIP_MODEL_LOAD=1 pytest ml_service/tests -v`
- **Frontend lint & build**: `npm run lint --workspace=frontend && npm run build --workspace=frontend`

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
