from PIL import Image
import torch
import os
import json

try:
    from transformers import LayoutLMv3ForTokenClassification, LayoutLMv3Processor
    HAS_TRANSFORMERS = True
except ImportError:
    HAS_TRANSFORMERS = False

try:
    import easyocr
    import numpy as np
    HAS_EASYOCR = True
except ImportError:
    HAS_EASYOCR = False

class DocumentExtractorModel:
    def __init__(self):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        print(f"Initializing ML model on {self.device}...")
        
        self.model_dir = os.path.join(os.path.dirname(__file__), "model_weights")
        self.is_loaded = False
        
        if HAS_TRANSFORMERS and os.path.exists(os.path.join(self.model_dir, "config.json")):
            try:
                print(f"Loading trained model from {self.model_dir}")
                self.processor = LayoutLMv3Processor.from_pretrained(self.model_dir, apply_ocr=False)
                self.model = LayoutLMv3ForTokenClassification.from_pretrained(self.model_dir)
                self.model.to(self.device)
                self.model.eval()
                self.is_loaded = True
                
                if HAS_EASYOCR:
                    print("Initializing EasyOCR...")
                    self.reader = easyocr.Reader(['en'], gpu=torch.cuda.is_available())
                else:
                    print("WARNING: easyocr not found. Real OCR will not work.")
            except Exception as e:
                print(f"Failed to load model: {e}")
        else:
            print(f"WARNING: Model weights not found in {self.model_dir} or transformers not installed.")
            print("Falling back to mock inference mode until training is completed.")

    
    
    
    def _preprocess_image(self, image: Image.Image, max_side: int = 1024) -> Image.Image:
        w, h = image.size
        if max(w, h) > max_side:
            scale = max_side / max(w, h)
            new_w = int(w * scale)
            new_h = int(h * scale)
            image = image.resize((new_w, new_h), Image.LANCZOS)
            print(f"  Resized image: ({w}x{h}) -> ({new_w}x{new_h})")
        return image

    def predict(self, image_path: str):
        image = Image.open(image_path).convert("RGB")
        print(f"Running ML inference on {image_path} | original size: {image.size}")

        
        image = self._preprocess_image(image, max_side=1024)
        
        if self.is_loaded and HAS_EASYOCR:
            print("Extracting text via EasyOCR...")
            
            
            
            ocr_results = self.reader.readtext(
                np.array(image),
                detail=1,
                paragraph=False,
                batch_size=8,
                workers=0,
            )
            
            words = []
            boxes = []
            width, height = image.size
            
            for (bbox, text, prob) in ocr_results:
                
                if prob < 0.3:
                    continue
                words.append(text)
                xs = [p[0] for p in bbox]
                ys = [p[1] for p in bbox]
                x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
                
                x0 = int(1000 * (x0 / width))
                y0 = int(1000 * (y0 / height))
                x1 = int(1000 * (x1 / width))
                y1 = int(1000 * (y1 / height))
                
                x0 = max(0, min(1000, x0))
                y0 = max(0, min(1000, y0))
                x1 = max(0, min(1000, x1))
                y1 = max(0, min(1000, y1))
                if x1 < x0: x1 = x0
                if y1 < y0: y1 = y0
                
                boxes.append([x0, y0, x1, y1])

            if not words:
                print("No text found.")
                words = ["dummy"]
                boxes = [[0, 0, 1000, 1000]]
            
            
            words = words[:512]
            boxes = boxes[:512]

            encoding = self.processor(
                image, 
                words, 
                boxes=boxes, 
                return_tensors="pt",
                truncation=True,
                padding="max_length",
                max_length=512
            ).to(self.device)
            
            
            with torch.inference_mode():
                outputs = self.model(**encoding)
            
            predictions = outputs.logits.argmax(-1).squeeze().tolist()
            word_ids = encoding.word_ids()

            id2label = self.model.config.id2label
            extracted_data = {}
            
            current_label = None
            current_words = []
            last_word_id = -1
            
            for idx, word_id in enumerate(word_ids):
                if word_id is None:
                    continue
                
                
                pred_val = predictions[idx] if isinstance(predictions, list) else predictions
                label = id2label[pred_val]
                
                if label == "O":
                    if current_label is not None:
                        if current_label not in extracted_data:
                            extracted_data[current_label] = []
                        extracted_data[current_label].append(" ".join(current_words))
                        current_label = None
                        current_words = []
                    continue
                
                clean_label = label[2:] if len(label) > 2 else label
                word_text = words[word_id]
                
                if label.startswith("B-"):
                    if current_label is not None:
                        if current_label not in extracted_data:
                            extracted_data[current_label] = []
                        extracted_data[current_label].append(" ".join(current_words))
                    current_label = clean_label
                    current_words = [word_text]
                    last_word_id = word_id
                elif label.startswith("I-"):
                    if current_label == clean_label:
                        if word_id != last_word_id:
                            current_words.append(word_text)
                            last_word_id = word_id
                    else:
                        if current_label is not None:
                            if current_label not in extracted_data:
                                extracted_data[current_label] = []
                            extracted_data[current_label].append(" ".join(current_words))
                        current_label = clean_label
                        current_words = [word_text]
                        last_word_id = word_id
            
            if current_label is not None:
                if current_label not in extracted_data:
                    extracted_data[current_label] = []
                extracted_data[current_label].append(" ".join(current_words))
            
            final_output = {}
            for k, v in extracted_data.items():
                final_output[k.lower()] = {
                    "value": v,
                    "confidence": 0.95,
                    "source": "pytorch_layoutlm_easyocr"
                }
                
            
            if not final_output:
                final_output["raw_text"] = {
                    "value": " ".join(words),
                    "confidence": 0.5,
                    "source": "easyocr_fallback"
                }
            
            return final_output
            
        else:
            return {
                "invoice_number": {"value": "ML-INV-9999", "confidence": 0.95, "source": "mock"},
                "invoice_date": {"value": "2026-10-15", "confidence": 0.98, "source": "mock"},
                "vendor_name": {"value": "Deep Learning Corp", "confidence": 0.88, "source": "mock"},
                "subtotal": {"value": 5000.00, "confidence": 0.92, "source": "mock"},
                "tax": {"value": 500.00, "confidence": 0.90, "source": "mock"},
                "total_amount": {"value": 5500.00, "confidence": 0.94, "source": "mock"}
            }

model_instance = DocumentExtractorModel()
