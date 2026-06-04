# 🤖 DocuParse AI

> **Intelligent Document Data Extraction Platform** — Upload invoices and bills, let AI extract structured data in seconds.

![DocuParse AI Banner](./frontend/src/assets/logo.png)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.x-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688.svg)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791.svg)](https://www.postgresql.org/)

---

## 📌 What is DocuParse AI?

**DocuParse AI** is a full-stack intelligent document processing platform. Users upload invoice images (PDF, PNG, JPG), and the system uses a fine-tuned **LayoutLMv3** transformer model — backed by **EasyOCR** for text detection — to automatically extract structured fields like:

- 🧾 Invoice Number & Date
- 🏢 Vendor Name & Address
- 💰 Subtotal, Tax, Discount, and Total Amount
- 📋 Bill-To / Customer Information

The platform features confidence scoring per field, validation flagging, a human-in-the-loop review interface, and supports export in **JSON** and **Excel (XLSX)** formats.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🧠 AI Extraction | Fine-tuned LayoutLMv3 + EasyOCR extracts invoice fields with confidence scores |
| 📊 Analytics Dashboard | Live metrics: total docs, completion rates, avg. AI confidence |
| ✅ Human-in-the-loop | Reviewers can correct any extracted field before approving |
| 🔐 Auth System | JWT-based authentication with email verification |
| 📥 Export | Download results as JSON or Excel (XLSX) |
| 🚦 Job Queue | Async processing via BullMQ + Redis — real-time status polling |
| 🐳 Docker-Ready | Full `docker-compose` stack for DB, Redis, and ML service |
| 🎨 Premium UI | Glassmorphism design with micro-animations, built in React + TailwindCSS |

---

## 🧱 Tech Stack

### Frontend
| Technology | Role |
|---|---|
| **React 19** | UI framework |
| **Vite 8** | Build tool & dev server |
| **TailwindCSS 3** | Utility-first styling |
| **TanStack Query v5** | Server state management & caching |
| **React Router v7** | Client-side routing |
| **Axios** | HTTP client |
| **xlsx (SheetJS)** | Excel export |
| **Lucide React** | Icon library |

### Backend
| Technology | Role |
|---|---|
| **Node.js + Express 5** | REST API server |
| **Knex.js** | SQL query builder & migrations |
| **PostgreSQL 15** | Primary relational database |
| **BullMQ** | Async job queue |
| **Redis 7** | Job queue broker |
| **JWT + Bcrypt** | Authentication & password hashing |
| **Multer** | File upload handling |
| **Nodemailer** | Email verification |

### ML Service
| Technology | Role |
|---|---|
| **FastAPI** | Python ML inference API |
| **PyTorch** | Deep learning runtime |
| **HuggingFace Transformers** | LayoutLMv3 model |
| **EasyOCR** | Optical character recognition |
| **Uvicorn** | ASGI server |

### Infrastructure
| Technology | Role |
|---|---|
| **Docker + Docker Compose** | Container orchestration |
| **PostgreSQL (Docker)** | Managed database |
| **Redis (Docker)** | Managed cache/queue |

---

## 🗂️ Project Structure

```
DocuParse AI/
├── frontend/            # React + Vite SPA
│   ├── src/
│   │   ├── pages/       # Dashboard, Analytics, DocumentReview, Login, Signup
│   │   ├── components/  # Layout, ErrorBoundary
│   │   ├── context/     # AuthContext
│   │   ├── services/    # Axios API client
│   │   └── assets/      # logo.png, images
│   └── index.html
├── backend/             # Node.js Express API
│   ├── src/
│   │   ├── controllers/ # Auth, Document controllers
│   │   ├── services/    # Business logic
│   │   ├── routes/      # auth, documents, metrics
│   │   ├── middlewares/ # JWT auth
│   │   ├── workers/     # BullMQ document processor
│   │   └── db/          # Knex config & migrations
│   └── .env
├── ml_service/          # Python FastAPI inference service
│   ├── app.py           # FastAPI endpoints
│   ├── inference.py     # LayoutLMv3 + EasyOCR model logic
│   └── model_weights/   # Fine-tuned model (place here)
├── training/            # Model training scripts
├── uploads/             # Shared volume for uploaded files
└── docker-compose.yml
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js 20+](https://nodejs.org/)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Python 3.10+](https://www.python.org/) (for local ML service)

---

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/docuparse-ai.git
cd docuparse-ai
```

### 2. Start Infrastructure (Database, Redis, ML Service)

```bash
docker-compose up -d
```

This starts:
- PostgreSQL on `localhost:5433`
- Redis on `localhost:6379`
- ML Inference Service on `localhost:8000`

### 3. Configure the Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your values (defaults work for local Docker setup)
```

Key `.env` variables:
```
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=5433
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=docuparse
JWT_SECRET=your_secret_key_here
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
ML_SERVICE_URL=http://127.0.0.1:8000
FRONTEND_URL=http://localhost:5174
```

### 4. Run Database Migrations

```bash
cd backend
npm install
npx knex migrate:latest
```

### 5. Start the Backend

```bash
npm run dev
# Backend running on http://localhost:4000
```

### 6. Start the Frontend

```bash
cd ../frontend
npm install
npm run dev
# Frontend running on http://localhost:5174
```

Open [http://localhost:5174](http://localhost:5174) in your browser.

---

## 📖 How to Use

1. **Sign Up** — Create an account and verify your email (check the Ethereal preview link in the terminal for local testing).
2. **Upload a Document** — From the Dashboard, drag-and-drop or click to upload an invoice image (PDF, PNG, JPG).
3. **Wait for Processing** — The system queues the job, the ML service extracts fields, and the status updates in real-time.
4. **Review & Correct** — Click "Review Document" to open the review panel. Each field shows its AI confidence score. Correct any mistakes inline.
5. **Approve & Export** — Click "Save & Approve" to finalize. Download the results as **JSON** or **XLSX** using the download buttons.
6. **Analytics** — Navigate to the Analytics tab for processing statistics and job history.

---

## 🧪 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create a new user account |
| `POST` | `/api/auth/login` | Authenticate and receive JWT |
| `GET` | `/api/auth/verify-email?token=` | Verify email address |
| `POST` | `/api/documents/upload` | Upload a document for processing |
| `GET` | `/api/documents` | List all documents for the current user |
| `GET` | `/api/documents/:id` | Get a specific document and its extracted fields |
| `PUT` | `/api/documents/:id/fields` | Update/correct extracted fields |
| `GET` | `/api/metrics` | Get analytics summary and recent jobs |

---

## 🤝 Contributing

Pull requests are welcome! For major changes, please open an issue first.

1. Fork the project
2. Create your feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
