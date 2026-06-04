# DocuParse AI Deployment Guide

This guide provides step-by-step instructions for deploying DocuParse AI to a production environment. 

The application consists of three main components:
1. **Frontend**: React SPA (Vite)
2. **Backend**: Node.js/Express API + Background Worker
3. **ML Service**: Python FastAPI + LayoutLMv3

---

## 1. Prerequisites
- A managed PostgreSQL instance (e.g., AWS RDS, Supabase, Neon).
- A managed Redis instance (e.g., AWS ElastiCache, Upstash).
- S3-compatible object storage (e.g., AWS S3, Cloudflare R2) for storing uploaded documents. *Note: Current code uses local file storage; for production, swap the `multer` disk storage with `multer-s3`.*
- Domains or subdomains for the Frontend, Backend, and ML Service.

---

## 2. Deploying the ML Service (FastAPI)
The ML Service requires a machine with enough RAM and ideally a GPU for faster EasyOCR processing, although it works on CPU.
**Recommended Provider**: Render (Background Worker / Web Service), AWS EC2, or Google Cloud Run.

### Steps for Docker/EC2:
1. Provision a VM (e.g., AWS EC2 `t3.medium` or `g4dn.xlarge` for GPU).
2. SSH into the instance and clone the repository.
3. Build and run the ML service Docker container:
   ```bash
   cd ml_service
   docker build -t docuparse-ml .
   docker run -d -p 8000:8000 --name ml_service docuparse-ml
   ```
4. Expose port 8000 securely (e.g., via Nginx reverse proxy) and assign a domain: `https://ml.api.yourdomain.com`.

---

## 3. Deploying the Backend (Node.js)
**Recommended Provider**: Render, Railway, Heroku, or AWS Elastic Beanstalk.

### Configuration (Environment Variables):
Configure the following in your hosting provider's dashboard:
- `PORT`: `4000` (or as required by provider)
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: Credentials for your managed PostgreSQL database.
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`: Credentials for your managed Redis instance.
- `JWT_SECRET`: A strong, random 64-character string.
- `ML_SERVICE_URL`: The URL of your deployed ML Service (e.g., `https://ml.api.yourdomain.com`).
- `FRONTEND_URL`: The domain where your frontend will be deployed (e.g., `https://docuparse.yourdomain.com`).

### Steps:
1. Connect your GitHub repository to your hosting provider.
2. Set the root directory to `/backend`.
3. Set the build command: `npm install && npx knex migrate:latest`
4. Set the start command: `npm start` (Make sure you have a `"start": "node src/index.js"` script in `package.json`).
5. (Optional) Run the BullMQ worker as a separate background process on your provider using the same environment variables and the command `node src/workers/document.worker.js`.

---

## 4. Deploying the Frontend (React + Vite)
**Recommended Provider**: Vercel, Netlify, or Cloudflare Pages.

### Configuration (Environment Variables):
- `VITE_API_URL`: The URL of your deployed backend (e.g., `https://api.docuparse.yourdomain.com/api`).

### Steps for Vercel/Netlify:
1. Connect your repository.
2. Set the root directory to `/frontend`.
3. Framework preset should automatically detect Vite.
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Add the `VITE_API_URL` environment variable.
5. Deploy!

---

## 5. Post-Deployment Verification
1. Open your deployed Frontend URL.
2. Sign up for a new account.
3. Verify that the confirmation email is simulated or sent (if SMTP is configured in `email.service.js`).
4. Log in and upload a test invoice.
5. Ensure the document processes successfully, which verifies that the Backend, Redis, Database, and ML Service are all communicating correctly.
