FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for EasyOCR / OpenCV
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces requires running as a non-root user (UID 1000)
RUN useradd -m -u 1000 user \
    && mkdir -p /app /home/user/.cache/huggingface /home/user/.cache/torch /home/user/.EasyOCR \
    && chown -R user:user /app /home/user

USER user
ENV HOME=/home/user
ENV PATH="/home/user/.local/bin:$PATH"
ENV HF_HOME=/home/user/.cache/huggingface
ENV TORCH_HOME=/home/user/.cache/torch
ENV EASYOCR_MODULE_PATH=/home/user/.EasyOCR

# Install CPU-only PyTorch (no torchaudio) and pinned dependencies
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.5.1 torchvision==0.20.1
COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Build-time sanity check for CPU-only torch
RUN python -c "import torch; print('torch:', torch.__version__, 'cuda:', torch.cuda.is_available())"

# Pre-download Hugging Face model and EasyOCR weights into /home/user caches
ARG MODEL_ID=Medhansh123/docuparse-layoutlmv3-cord
ENV MODEL_ID=${MODEL_ID}
RUN python -c "from transformers import LayoutLMv3ForTokenClassification, LayoutLMv3Processor; import easyocr; LayoutLMv3Processor.from_pretrained('${MODEL_ID}', apply_ocr=False); LayoutLMv3ForTokenClassification.from_pretrained('${MODEL_ID}'); easyocr.Reader(['en'], gpu=False)"

# Copy source code
COPY --chown=user . .

# Hugging Face Spaces expects port 7860 by default.
# Override PORT env var (e.g. PORT=8000 in docker-compose) for other platforms.
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-7860}"]
