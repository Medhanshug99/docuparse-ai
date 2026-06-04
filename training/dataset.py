import json
import os
from PIL import Image
from torch.utils.data import Dataset, ConcatDataset
from datasets import load_dataset
import torch

def normalize_bbox(bbox, width, height):
    return [
        int(1000 * (bbox[0] / width)),
        int(1000 * (bbox[1] / height)),
        int(1000 * (bbox[2] / width)),
        int(1000 * (bbox[3] / height))
    ]

def clamp_bbox(bbox):
    x0, y0, x1, y1 = bbox
    x0 = max(0, min(1000, x0))
    y0 = max(0, min(1000, y0))
    x1 = max(0, min(1000, x1))
    y1 = max(0, min(1000, y1))
    if x1 < x0: x1 = x0
    if y1 < y0: y1 = y0
    return [x0, y0, x1, y1]

class FunsdDataset(Dataset):
    def __init__(self, data_dir, processor, max_length=512):
        self.data_dir = data_dir
        self.processor = processor
        self.max_length = max_length
        self.samples = []
        
        img_dir = os.path.join(data_dir, "images")
        ann_dir = os.path.join(data_dir, "annotations")
        
        if os.path.exists(img_dir) and os.path.exists(ann_dir):
            for file in os.listdir(img_dir):
                if file.endswith((".png", ".jpg")):
                    base = os.path.splitext(file)[0]
                    ann_file = os.path.join(ann_dir, base + ".json")
                    if os.path.exists(ann_file):
                        self.samples.append((os.path.join(img_dir, file), ann_file))
                        
    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        img_path, ann_path = self.samples[idx]
        image = Image.open(img_path).convert("RGB")
        width, height = image.size
        
        with open(ann_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            
        words = []
        boxes = []
        labels = []
        
        for item in data.get("form", []):
            text = item.get("text", "")
            box = item.get("box", [0, 0, 0, 0])
            label = item.get("label", "other")
            
            sub_words = text.split()
            for w in sub_words:
                if w.strip():
                    words.append(w.strip())
                    norm_box = normalize_bbox(box, width, height)
                    boxes.append(clamp_bbox(norm_box))
                    labels.append(f"B-{label.upper()}")
                    
        encoding = self.processor(
            image,
            words,
            boxes=boxes,
            word_labels=None,
            truncation=True,
            padding="max_length",
            max_length=self.max_length,
            return_tensors="pt"
        )
        
        encoding = {k: v.squeeze(0) for k, v in encoding.items()}
        encoding["labels"] = torch.zeros(self.max_length, dtype=torch.long)
        
        return encoding

class HfDocumentDataset(Dataset):
    def __init__(self, hf_dataset, processor, max_length=512, limit=None):
        self.dataset = hf_dataset
        if limit:
            self.dataset = self.dataset.select(range(min(limit, len(self.dataset))))
        self.processor = processor
        self.max_length = max_length
        
    def __len__(self):
        return len(self.dataset)
        
    def __getitem__(self, idx):
        item = self.dataset[idx]
        
        image = item.get("image")
        if not image and "file" in item:
            image = Image.open(item["file"]).convert("RGB")
        
        width, height = image.size
        
        words = item.get("words", ["dummy_word"])
        boxes = item.get("bboxes", [[10, 10, 50, 50]])
        
        norm_boxes = [clamp_bbox(normalize_bbox(b, width, height)) for b in boxes]
        
        encoding = self.processor(
            image,
            words,
            boxes=norm_boxes,
            truncation=True,
            padding="max_length",
            max_length=self.max_length,
            return_tensors="pt"
        )
        
        encoding = {k: v.squeeze(0) for k, v in encoding.items()}
        encoding["labels"] = torch.zeros(self.max_length, dtype=torch.long)
        
        return encoding

def get_multi_dataset(processor, max_length=512, limit_per_dataset=50):
    datasets = []
    
    funsd_path = os.path.join(os.path.dirname(__file__), "Funsd", "dataset", "training_data")
    if os.path.exists(funsd_path):
        funsd_ds = FunsdDataset(funsd_path, processor, max_length)
        if len(funsd_ds) > 0:
            datasets.append(funsd_ds)
            print(f"Loaded FUNSD: {len(funsd_ds)} samples")
            
    try:
        print("Loading CORD dataset...")
        cord_raw = load_dataset("naver-clova-ix/cord-v2", split="train")
        cord_ds = HfDocumentDataset(cord_raw, processor, max_length, limit=limit_per_dataset)
        datasets.append(cord_ds)
        print(f"Loaded CORD: {len(cord_ds)} samples")
    except Exception as e:
        print(f"Failed to load CORD: {e}")
        
    
        
    if not datasets:
        raise ValueError("No datasets could be loaded.")
        
    combined = ConcatDataset(datasets)
    print(f"Total multi-dataset samples: {len(combined)}")
    return combined
