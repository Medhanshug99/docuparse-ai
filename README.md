# DocuParse AI

Receipt data extraction platform that extracts totals, taxes, and line items from uploaded receipts using LayoutLMv3 and EasyOCR, with an async job queue and a human review interface.

[![CI](https://github.com/Medhanshug99/docuparse-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Medhanshug99/docuparse-ai/actions/workflows/ci.yml)

## Overview

DocuParse AI lets users upload receipt files (PNG, JPG, or single-page PDF) through a React web interface. The Node.js/Express backend stores document metadata in PostgreSQL, enqueues extraction jobs in Redis via BullMQ, and dispatches the file to a FastAPI ML service. The ML service runs EasyOCR for word and bounding-box detection and a fine-tuned LayoutLMv3 token-classification model (`Medhansh123/docuparse-layoutlmv3-cord`) to extract structured fields and line items. A validation step flags missing totals, low-confidence fields, or arithmetic mismatches for manual review before export to JSON or XLSX.

## Architecture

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

## Features

- Authentication with bcrypt password hashing, JWT bearer tokens, and Zod request validation.
- Asynchronous document processing via BullMQ and Redis with 3 retry attempts and exponential backoff on 5xx/timeout errors from the ML service.
- LayoutLMv3 + EasyOCR extraction mapped from CORD labels (`shared/cord_mapping.json`) into `total_amount`, `subtotal`, `tax`, `discount`, payment/service fields, and `line_items`.
- Rule-based validation (`backend/src/services/validation.service.js`) checking required `total_amount`, confidence `< 0.80`, and `subtotal + tax - discount == total_amount`.
- Review UI (`DocumentReview.jsx`) for editing extracted fields, viewing line items, approving documents, and exporting JSON or XLSX.
- Per-user metrics dashboard (`GET /api/metrics`) showing status counts, average field confidence, and recent jobs.

## Evaluation

`microsoft/layoutlmv3-base` was fine-tuned for token classification on the CORD receipt dataset (`nielsr/cord-layoutlmv3`: 800 train, 100 validation, 100 test, 61 labels) for 10 epochs (learning rate `2e-5`, batch size 4, seed 42, fp16) on one Kaggle T4 GPU (about 16 minutes). The best checkpoint was selected on the validation split in a single training run, and the test split was held out for final `seqeval` evaluation. Published weights are hosted at [Medhansh123/docuparse-layoutlmv3-cord](https://huggingface.co/Medhansh123/docuparse-layoutlmv3-cord).

### Entity-level test metrics (CORD given words and boxes)

| Metric | Score | Notes |
|---|---|---|
| Micro precision | 0.939 | `seqeval`, 100 test receipts, no OCR |
| Micro recall | 0.952 | `seqeval`, 100 test receipts, no OCR |
| Micro F1 | 0.946 | `seqeval`, 100 test receipts, no OCR |
| Macro F1 | 0.735 | Rare labels weak (see below) |

Rare labels with 0.000 F1 on 3-7 test samples each: `MENU.ETC`, `MENU.ITEMSUBTOTAL`, `TOTAL.MENUTYPE_CNT`, `TOTAL.TOTAL_ETC`. `TOTAL.EMONEYPRICE` scores 0.200 on 2 test samples.

### TOTAL.TOTAL_PRICE exact match (95 test receipts with a total label)

Metric definition: digits-only exact match comparing the highest-confidence predicted `TOTAL.TOTAL_PRICE` entity against ground truth across the 95 CORD test receipts that contain a total label.

| Input mode | Exact match | No total prediction |
|---|---|---|
| Given words and boxes (`predict_from_words`) | 94/95 (98.9%) | 1 |
| Full pipeline with EasyOCR (`predict`, image in) | 20/95 (21.1%) | 27 |

### Interpretation

The model is accurate when given clean words and bounding boxes (0.946 micro F1 and 98.9% total exact match). In end-to-end inference from raw images, the EasyOCR stage is the current bottleneck and causes scores on pre-extracted CORD words and boxes not to transfer to raw images.

Full per-label classification report: [docs/docuparse_test_report.txt](docs/docuparse_test_report.txt).

### Reproducing

- Training: [training/train_cord.py](training/train_cord.py)
- Entity-level `seqeval` report: [ml_service/evaluate_cord.py](ml_service/evaluate_cord.py)
- `TOTAL.TOTAL_PRICE` exact-match comparison: [ml_service/evaluate_total_match.py](ml_service/evaluate_total_match.py)

Run on a GPU notebook (for example Kaggle):

```bash
pip install -r ml_service/requirements.txt datasets
python ml_service/evaluate_total_match.py
```

## Limitations and next steps

### Limitations

- **Receipts only**: Fine-tuned on CORD receipts (`nielsr/cord-layoutlmv3`), not general B2B invoices.
- **OCR bottleneck**: EasyOCR lowers real accuracy to 21.1% `TOTAL.TOTAL_PRICE` exact match on the CORD test split (compared to 98.9% with given words and boxes).
- **Rare labels are weak**: Macro F1 is 0.735 (vs. 0.946 micro F1) because rare CORD labels have only 2-7 test samples.
- **Single training run**: Trained once with a single random seed (`42`); variance across seeds is not measured.
- **Missing invoice fields**: Invoice number, invoice date, vendor name, and due date are not predicted by this model and are not extracted.
- **No latency or throughput benchmark**: No end-to-end latency or throughput benchmark has been run yet.
- **First-page PDF only**: `_load_image` in `ml_service/inference.py` uses `pypdfium2` to render only the first page (`pdf[0]` at `scale=2.0`) and rejects empty or corrupted files with HTTP 400.

### Next steps

- Evaluate a word-level OCR engine (for example docTR or PaddleOCR) and re-measure with `ml_service/evaluate_total_match.py`.
- Retrain on a mix of receipts and invoices so invoice-specific fields are covered.
- Add a latency benchmark on the deployment hardware.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, TailwindCSS 3, TanStack Query v5, React Router v7, Axios, SheetJS (`xlsx`), Lucide React |
| Backend | Node.js (JavaScript), Express 5, Knex.js, PostgreSQL 15, BullMQ, Redis 7, JWT, Bcrypt, Multer, Nodemailer, Zod |
| ML Service | Python 3.10+, FastAPI, PyTorch, Hugging Face Transformers (`LayoutLMv3ForTokenClassification`), EasyOCR, `pypdfium2` |
| Infrastructure | Docker, Docker Compose, GitHub Actions |

## Getting started

### Prerequisites

- Node.js 20+ (CI uses Node 22)
- Docker Desktop
- Python 3.10+ (if running `ml_service` outside Docker)

### Environment variables

Copy `backend/.env.example` to `backend/.env` and adjust values as needed. Key variables in [backend/.env.example](backend/.env.example):

- `PORT`, `NODE_ENV`
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`
- `JWT_SECRET` (required when `NODE_ENV=production`)
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_TLS`
- `ML_SERVICE_URL`
- `FRONTEND_URL`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`

### Commands

1. Start PostgreSQL, Redis, and the ML service:

```bash
docker-compose up -d
```

2. Run database migrations and start the backend:

```bash
cd backend
cp .env.example .env
npm install
npx knex migrate:latest
npm run dev
```

3. Start the frontend:

```bash
cd frontend
npm install
npm run dev
```

## API endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create a user account (`role` is always `user`) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive a JWT |
| `GET` | `/api/auth/verify-email` | Public | Verify email address using `?token=` |
| `POST` | `/api/documents/upload` | Bearer JWT | Upload a receipt (`PDF`, `JPG`, `PNG`, max 10 MB) and queue extraction |
| `GET` | `/api/documents` | Bearer JWT | List documents owned by the current user (optional `?status=`) |
| `GET` | `/api/documents/:id` | Bearer JWT | Get metadata for an owned document |
| `GET` | `/api/documents/:id/result` | Bearer JWT | Get extracted fields, validation statuses, and `line_items` |
| `PATCH` | `/api/documents/:id/fields` | Bearer JWT | Update extracted fields (Zod-validated) and mark `completed` |
| `DELETE` | `/api/documents/:id` | Bearer JWT | Delete an owned document, cascaded rows, and uploaded file |
| `GET` | `/api/metrics` | Bearer JWT | Get document counts, average field confidence, and recent jobs |
| `GET` | `/api/health` | Public | Backend health check |

## Project structure

```text
DocuParse AI/
├── .github/workflows/ci.yml   # GitHub Actions CI workflow
├── backend/                   # Node.js / Express API, BullMQ worker, Knex migrations
├── docs/                      # Evaluation reports
├── frontend/                  # React + Vite SPA
├── ml_service/                # FastAPI + EasyOCR + LayoutLMv3 inference service
├── shared/                    # Shared Zod schemas and CORD field mapping
├── training/                  # Reproducible LayoutLMv3 CORD training script
└── docker-compose.yml         # Local PostgreSQL, Redis, and ML service stack
```

## Testing

- Backend tests (mocked DB, Redis, and email):
  ```bash
  npm test --workspace=backend
  ```
- ML service unit tests (offline, no model download):
  ```bash
  SKIP_MODEL_LOAD=1 python -m pytest ml_service/tests -v
  ```
- Frontend lint and production build:
  ```bash
  npm run lint --workspace=frontend
  npm run build --workspace=frontend
  ```

GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs `npm ci`, backend tests, frontend lint and build on Node 22, and `ml_service` pytest on Python 3.11.
