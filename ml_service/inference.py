import os
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image, UnidentifiedImageError
import torch

try:
    import pypdfium2 as pdfium
    HAS_PDFIUM = True
except ImportError:
    HAS_PDFIUM = False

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


DEFAULT_MODEL_ID = "Medhansh123/docuparse-layoutlmv3-cord"
LOCAL_WEIGHTS_DIR = os.environ.get("MODEL_WEIGHTS_DIR", "/app/model_weights")
MODEL_SOURCE = "layoutlmv3_cord_easyocr"


def split_ocr_segment_to_words(
    text: str,
    bbox: List[List[float]],
    width: int,
    height: int,
) -> Tuple[List[str], List[List[int]]]:
    """Split an OCR text segment into words with 0-1000 boxes proportional to char counts."""
    segment_words = str(text).split()
    if not segment_words or width <= 0 or height <= 0:
        return [], []

    xs = [p[0] for p in bbox]
    ys = [p[1] for p in bbox]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)

    ny0 = max(0, min(1000, int(1000 * (y0 / height))))
    ny1 = max(0, min(1000, int(1000 * (y1 / height))))
    if ny1 < ny0:
        ny1 = ny0

    total_chars = sum(len(w) for w in segment_words)
    if total_chars == 0:
        return [], []

    words_out: List[str] = []
    boxes_out: List[List[int]] = []
    cum_chars = 0
    seg_width = x1 - x0

    for w in segment_words:
        wx0 = x0 + seg_width * (cum_chars / total_chars)
        cum_chars += len(w)
        wx1 = x0 + seg_width * (cum_chars / total_chars)

        nx0 = max(0, min(1000, int(1000 * (wx0 / width))))
        nx1 = max(0, min(1000, int(1000 * (wx1 / width))))
        if nx1 < nx0:
            nx1 = nx0

        words_out.append(w)
        boxes_out.append([nx0, ny0, nx1, ny1])

    return words_out, boxes_out


def sort_words_reading_order(
    words: List[str],
    boxes: List[List[int]],
    y_overlap_threshold: float = 0.5,
) -> Tuple[List[str], List[List[int]]]:
    """Sort words top-to-bottom, left-to-right, grouping into lines by vertical overlap."""
    if not words or len(words) != len(boxes):
        return words, boxes

    items = sorted(zip(words, boxes), key=lambda wb: (wb[1][1], wb[1][0]))

    lines: List[List[Tuple[str, List[int]]]] = []
    line_y_ranges: List[List[int]] = []

    for word, box in items:
        y0, y1 = box[1], box[3]
        if not lines:
            lines.append([(word, box)])
            line_y_ranges.append([y0, y1])
            continue

        ly0, ly1 = line_y_ranges[-1]
        overlap = max(0, min(y1, ly1) - max(y0, ly0))
        min_height = max(1, min(y1 - y0, ly1 - ly0))
        y_center = (y0 + y1) / 2.0

        if (overlap / min_height) >= y_overlap_threshold or (ly0 <= y_center <= ly1):
            lines[-1].append((word, box))
            line_y_ranges[-1][0] = min(ly0, y0)
            line_y_ranges[-1][1] = max(ly1, y1)
        else:
            lines.append([(word, box)])
            line_y_ranges.append([y0, y1])

    sorted_words: List[str] = []
    sorted_boxes: List[List[int]] = []
    for line in lines:
        line.sort(key=lambda wb: wb[1][0])
        for word, box in line:
            sorted_words.append(word)
            sorted_boxes.append(box)

    return sorted_words, sorted_boxes


def decode_token_predictions(
    words: List[str],
    word_ids: List[Optional[int]],
    pred_ids: List[int],
    token_probs: List[float],
    id2label: Dict[Any, str],
) -> List[Dict[str, Any]]:
    """Aggregate sub-token predictions per word, then merge consecutive words into entities."""
    # Step 1: Aggregate token predictions per word_id
    # Use the first sub-token's predicted label and the mean softmax probability over all sub-tokens.
    word_preds: List[Dict[str, Any]] = []
    word_buckets: Dict[int, Dict[str, Any]] = {}
    word_order: List[int] = []

    for idx, word_id in enumerate(word_ids):
        if word_id is None or not (0 <= word_id < len(words)):
            continue

        pred_id = int(pred_ids[idx])
        label = id2label.get(pred_id) or id2label.get(str(pred_id)) or "O"
        prob = float(token_probs[idx])

        if word_id not in word_buckets:
            word_buckets[word_id] = {"label": label, "probs": [prob]}
            word_order.append(word_id)
        else:
            word_buckets[word_id]["probs"].append(prob)

    for wid in word_order:
        bucket = word_buckets[wid]
        probs = bucket["probs"]
        word_preds.append({
            "word": words[wid],
            "label": bucket["label"],
            "confidence": sum(probs) / len(probs),
        })

    # Step 2: Merge consecutive words with the same entity label
    entities: List[Dict[str, Any]] = []
    current_label: Optional[str] = None
    current_words: List[str] = []
    current_confs: List[float] = []

    def flush_entity() -> None:
        nonlocal current_label, current_words, current_confs
        if current_label is not None and current_words:
            value = " ".join(current_words).strip()
            if value:
                mean_conf = sum(current_confs) / len(current_confs)
                entities.append({
                    "label": current_label,
                    "value": value,
                    "confidence": round(float(mean_conf), 4),
                })
        current_label = None
        current_words = []
        current_confs = []

    for wp in word_preds:
        label = wp["label"]
        word_text = wp["word"]
        word_conf = wp["confidence"]

        if label == "O":
            flush_entity()
            continue

        is_bio_begin = label.startswith("B-")
        is_bio_inside = label.startswith("I-")
        clean_label = label[2:] if (is_bio_begin or is_bio_inside) else label

        if is_bio_begin:
            flush_entity()
            current_label = clean_label
            current_words = [word_text]
            current_confs = [word_conf]
        elif is_bio_inside:
            if current_label == clean_label:
                current_words.append(word_text)
                current_confs.append(word_conf)
            else:
                flush_entity()
                current_label = clean_label
                current_words = [word_text]
                current_confs = [word_conf]
        else:
            if current_label == clean_label:
                current_words.append(word_text)
                current_confs.append(word_conf)
            else:
                flush_entity()
                current_label = clean_label
                current_words = [word_text]
                current_confs = [word_conf]

    flush_entity()
    return entities


def aggregate_entities_to_fields(entities: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Aggregate ordered entity spans into a label-keyed summary dict."""
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for ent in entities:
        grouped.setdefault(ent["label"], []).append(ent)

    fields: Dict[str, Dict[str, Any]] = {}
    for label, items in grouped.items():
        if len(items) == 1:
            value: Any = items[0]["value"]
        else:
            value = [item["value"] for item in items]
        mean_conf = sum(item["confidence"] for item in items) / len(items)
        fields[label] = {
            "value": value,
            "confidence": round(float(mean_conf), 4),
            "source": MODEL_SOURCE,
        }
    return fields


class DocumentExtractorModel:
    def __init__(self, model_id: Optional[str] = None):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model_id = model_id or os.environ.get("MODEL_ID", DEFAULT_MODEL_ID)
        self.model_revision = os.environ.get("MODEL_REVISION") or None
        self.allow_mock = os.environ.get("ALLOW_MOCK_INFERENCE", "0") == "1"
        self.is_loaded = False
        self.mock_mode = False
        self.load_error: Optional[str] = None
        self.processor = None
        self.model = None
        self.reader = None

        if os.environ.get("SKIP_MODEL_LOAD") == "1":
            self.load_error = "Model loading skipped (SKIP_MODEL_LOAD=1)"
            if self.allow_mock:
                self.mock_mode = True
            return

        if not HAS_TRANSFORMERS:
            self.load_error = "transformers package is not installed"
            print(f"ERROR: {self.load_error}")
            if self.allow_mock:
                self.mock_mode = True
            return

        if not HAS_EASYOCR:
            self.load_error = "easyocr package is not installed"
            print(f"ERROR: {self.load_error}")
            if self.allow_mock:
                self.mock_mode = True
            return

        try:
            load_source = (
                LOCAL_WEIGHTS_DIR
                if os.path.exists(os.path.join(LOCAL_WEIGHTS_DIR, "config.json"))
                else self.model_id
            )
            load_kwargs: Dict[str, Any] = {}
            if load_source == self.model_id and self.model_revision:
                load_kwargs["revision"] = self.model_revision

            print(f"Loading model '{load_source}' on {self.device}...")
            self.processor = LayoutLMv3Processor.from_pretrained(
                load_source, apply_ocr=False, **load_kwargs
            )
            self.model = LayoutLMv3ForTokenClassification.from_pretrained(
                load_source, **load_kwargs
            )
            self.model.to(self.device)
            self.model.eval()

            print("Initializing EasyOCR...")
            self.reader = easyocr.Reader(["en"], gpu=torch.cuda.is_available())
            self.is_loaded = True
            self.mock_mode = False
            print(f"Model '{load_source}' loaded successfully.")
        except Exception as e:
            self.load_error = str(e)
            self.is_loaded = False
            self.mock_mode = self.allow_mock
            print(f"ERROR: Failed to load model '{self.model_id}': {e}")

    def _preprocess_image(self, image: Image.Image, max_side: int = 1024) -> Image.Image:
        w, h = image.size
        if max(w, h) > max_side:
            scale = max_side / max(w, h)
            new_w = int(w * scale)
            new_h = int(h * scale)
            image = image.resize((new_w, new_h), Image.LANCZOS)
        return image

    def _run_ocr(self, image: Image.Image):
        ocr_results = self.reader.readtext(
            np.array(image),
            detail=1,
            paragraph=False,
            batch_size=8,
            workers=0,
        )

        words: List[str] = []
        boxes: List[List[int]] = []
        width, height = image.size

        for (bbox, text, prob) in ocr_results:
            text_str = str(text).strip()
            if not text_str:
                continue
            # Keep numeric-looking text even if EasyOCR confidence is below 0.3
            has_digit = any(ch.isdigit() for ch in text_str)
            if prob < 0.3 and not has_digit:
                continue
            seg_words, seg_boxes = split_ocr_segment_to_words(text_str, bbox, width, height)
            words.extend(seg_words)
            boxes.extend(seg_boxes)

        return sort_words_reading_order(words, boxes)

    def _load_image(self, file_path: str) -> Image.Image:
        """Load an image or render the first page of a PDF to RGB PIL Image."""
        is_pdf = file_path.lower().endswith(".pdf")
        if not is_pdf:
            try:
                with open(file_path, "rb") as f:
                    is_pdf = f.read(5) == b"%PDF-"
            except OSError as e:
                raise ValueError(f"Cannot read input file: {e}") from e

        if is_pdf:
            if not HAS_PDFIUM:
                raise RuntimeError("pypdfium2 is required to process PDF files")
            pdf = None
            try:
                pdf = pdfium.PdfDocument(file_path)
                if len(pdf) == 0:
                    raise ValueError("PDF file contains no pages")
                page = pdf[0]
                bitmap = page.render(scale=2.0)
                pil_image = bitmap.to_pil().convert("RGB")
                page.close()
                return pil_image
            except ValueError:
                raise
            except Exception as e:
                raise ValueError(f"Invalid or corrupted PDF file: {e}") from e
            finally:
                if pdf is not None:
                    pdf.close()

        try:
            return Image.open(file_path).convert("RGB")
        except (UnidentifiedImageError, OSError) as e:
            raise ValueError(f"Invalid or corrupted image file: {e}") from e

    def _chunk_words_and_boxes(
        self,
        words: List[str],
        boxes: List[List[int]],
        max_tokens: int = 510,
    ) -> List[Tuple[List[str], List[List[int]]]]:
        """Split words/boxes into windows that fit within LayoutLMv3's 512-token limit."""
        tokenizer = getattr(self.processor, "tokenizer", None)
        if tokenizer is not None and words:
            enc = tokenizer(words, boxes=boxes, add_special_tokens=False)
            counts = [0] * len(words)
            for wid in enc.word_ids():
                if wid is not None and 0 <= wid < len(counts):
                    counts[wid] += 1
            word_token_counts = [max(1, c) for c in counts]
        else:
            word_token_counts = [1] * len(words)

        chunks: List[Tuple[List[str], List[List[int]]]] = []
        cur_words: List[str] = []
        cur_boxes: List[List[int]] = []
        cur_tokens = 0

        for w, b, tok_cnt in zip(words, boxes, word_token_counts):
            if cur_words and (cur_tokens + tok_cnt) > max_tokens:
                chunks.append((cur_words, cur_boxes))
                cur_words = [w]
                cur_boxes = [b]
                cur_tokens = tok_cnt
            else:
                cur_words.append(w)
                cur_boxes.append(b)
                cur_tokens += tok_cnt

        if cur_words:
            chunks.append((cur_words, cur_boxes))

        return chunks

    def predict_from_words(
        self,
        image: Image.Image,
        words: List[str],
        boxes: List[List[int]],
    ) -> Dict[str, Any]:
        """Run LayoutLMv3 inference on an RGB image with pre-extracted 0-1000 [x0,y0,x1,y1] word boxes."""
        if not self.is_loaded or self.model is None or self.processor is None:
            raise RuntimeError(f"Model is not loaded: {self.load_error or 'unknown error'}")

        if not words:
            return {"entities": [], "fields": {}}

        if len(words) != len(boxes):
            raise ValueError(f"words ({len(words)}) and boxes ({len(boxes)}) must have the same length")

        all_entities: List[Dict[str, Any]] = []
        for win_words, win_boxes in self._chunk_words_and_boxes(words, boxes, max_tokens=510):
            encoding = self.processor(
                image,
                win_words,
                boxes=win_boxes,
                return_tensors="pt",
                truncation=True,
                padding="max_length",
                max_length=512,
            )
            word_ids = encoding.word_ids()
            encoding_on_device = {k: v.to(self.device) for k, v in encoding.items()}

            with torch.inference_mode():
                outputs = self.model(**encoding_on_device)

            logits = outputs.logits.squeeze(0)
            probs = torch.softmax(logits, dim=-1)
            pred_ids_tensor = logits.argmax(dim=-1)
            token_probs = probs.gather(1, pred_ids_tensor.unsqueeze(1)).squeeze(1).tolist()
            pred_ids = pred_ids_tensor.tolist()

            chunk_entities = decode_token_predictions(
                words=win_words,
                word_ids=word_ids,
                pred_ids=pred_ids,
                token_probs=token_probs,
                id2label=self.model.config.id2label,
            )
            all_entities.extend(chunk_entities)

        fields = aggregate_entities_to_fields(all_entities)

        return {
            "entities": all_entities,
            "fields": fields,
        }

    def _mock_predict(self) -> Dict[str, Any]:
        entities = [
            {"label": "TOTAL.TOTAL_PRICE", "value": "55.00", "confidence": 0.99},
        ]
        return {
            "entities": entities,
            "fields": aggregate_entities_to_fields(entities),
            "inference_mode": "mock",
        }

    def predict(self, image_path: str) -> Dict[str, Any]:
        if not self.is_loaded or self.model is None or self.processor is None or self.reader is None:
            if self.mock_mode:
                return self._mock_predict()
            raise RuntimeError(f"Model is not loaded: {self.load_error or 'unknown error'}")

        image = self._load_image(image_path)
        image = self._preprocess_image(image, max_side=1024)

        words, boxes = self._run_ocr(image)
        result = self.predict_from_words(image, words, boxes)
        result["inference_mode"] = "model"
        return result


model_instance = DocumentExtractorModel()
