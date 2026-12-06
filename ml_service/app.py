from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import Optional
import base64
import tempfile
import os

from inference import model_instance

app = FastAPI(title="DocuParse ML Inference Service")


class PredictRequest(BaseModel):
    # Production: base64-encoded image/PDF bytes (works across any network boundary)
    image_base64: Optional[str] = None
    # Local dev only: file path (only works when ML service shares filesystem with backend)
    image_path: Optional[str] = None


@app.get("/health")
def health_check():
    if not model_instance.is_loaded:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "detail": model_instance.load_error or "Model not loaded",
                "device": str(model_instance.device),
            },
        )
    return {
        "status": "ok",
        "model_id": model_instance.model_id,
        "device": str(model_instance.device),
    }


@app.post("/predict")
def predict_document(req: PredictRequest):
    if not model_instance.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=f"Model not loaded: {model_instance.load_error or 'unavailable'}",
        )

    if req.image_base64:
        try:
            img_bytes = base64.b64decode(req.image_base64)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid base64 data: {e}")

        suffix = ".pdf" if img_bytes.startswith(b"%PDF-") else ".png"
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(img_bytes)
                tmp_path = tmp.name

            results = model_instance.predict(tmp_path)
            return {"success": True, "data": results}
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
        finally:
            if tmp_path and os.path.exists(tmp_path):
                os.unlink(tmp_path)

    elif req.image_path:
        image_path = req.image_path
        if not os.path.exists(image_path):
            filename = os.path.basename(image_path)
            local_path = os.path.join(
                os.path.dirname(os.path.dirname(__file__)), "uploads", filename
            )
            if os.path.exists(local_path):
                image_path = local_path
            else:
                raise HTTPException(status_code=404, detail="Image file not found")

        try:
            results = model_instance.predict(image_path)
            return {"success": True, "data": results}
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    else:
        raise HTTPException(
            status_code=400,
            detail="Provide either 'image_base64' (production) or 'image_path' (local dev).",
        )


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 7860))
    uvicorn.run(app, host="0.0.0.0", port=port)
