import time
import numpy as np
import cv2
from PIL import Image
from dataclasses import dataclass, field
from typing import Optional, List
from collections import deque

from transformers import pipeline

@dataclass
class InferenceResult:
    detected:   bool
    letter:     Optional[str]
    index:      Optional[int]
    confidence: float
    latency_ms: int

MODEL_NAME = "prithivMLmods/Alphabet-Sign-Language-Detection"

# ── Tuning constants ───────────────────────────────────────────
# Number of consecutive frames with the same letter before we accept it.
# This kills random flickering noise without real hand involvement.
STABILITY_FRAMES = 3

# Confidence must exceed this to even count a frame toward stability.
# Set to ~60% — the model should be very sure before we start counting.
CONFIDENCE_FLOOR  = 0.40


def _smart_crop(frame_bgr: np.ndarray) -> np.ndarray:
    """
    Crop the frame to the hand region using HSV skin color segmentation.
    This gives the model an isolated view of the hand for much higher accuracy.
    """
    h, w = frame_bgr.shape[:2]
    
    # Pre-crop bottom 20% to avoid body overlap if possible
    frame_trimmed = frame_bgr[: int(h * 0.85), :]
    
    # Convert to HSV for robust color segmentation
    hsv = cv2.cvtColor(frame_trimmed, cv2.COLOR_BGR2HSV)
    
    # General skin color bounds in HSV
    lower_skin = np.array([0, 20, 70], dtype=np.uint8)
    upper_skin = np.array([20, 255, 255], dtype=np.uint8)
    
    # Create mask and clean it up
    mask = cv2.inRange(hsv, lower_skin, upper_skin)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.erode(mask, kernel, iterations=1)
    mask = cv2.dilate(mask, kernel, iterations=2)
    mask = cv2.GaussianBlur(mask, (5, 5), 0)
    
    # Find contours
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    if contours:
        # Find the largest contour (assuming it's the hand)
        c = max(contours, key=cv2.contourArea)
        if cv2.contourArea(c) > 1000: # Threshold to ignore tiny spots
            x, y, cw, ch = cv2.boundingRect(c)
            
            # Make the bounding box a square to avoid distortion
            side = max(cw, ch)
            
            # Add some padding
            padding = int(side * 0.2)
            side += padding * 2
            
            # Center of the contour
            cx, cy = x + cw // 2, y + ch // 2
            
            x1 = max(0, cx - side // 2)
            y1 = max(0, cy - side // 2)
            x2 = min(frame_trimmed.shape[1], x1 + side)
            y2 = min(frame_trimmed.shape[0], y1 + side)
            
            # Adjust to make it truly square if clamped by edges
            actual_w = x2 - x1
            actual_h = y2 - y1
            
            if actual_w > 0 and actual_h > 0:
                crop = frame_trimmed[y1:y2, x1:x2]
                return crop

    # Fallback to static center crop if no skin found
    ht, wt = frame_trimmed.shape[:2]
    side = int(min(wt, ht) * 0.55)
    cx, cy = wt // 2, ht // 2
    x1, y1 = max(0, cx - side // 2), max(0, cy - side // 2)
    crop = frame_trimmed[y1:y1+side, x1:x1+side]
    if crop.size == 0:
        return frame_bgr
    return crop


class ASLInferenceEngine:
    def __init__(self, model_dir: str = "models", confidence_threshold: float = 0.40):
        self.threshold = max(confidence_threshold, CONFIDENCE_FLOOR)

        print(f"[SignSense] Loading HuggingFace pipeline: {MODEL_NAME} ...")
        self._pipe = pipeline("image-classification", model=MODEL_NAME)
        self.labels: List[str] = list(self._pipe.model.config.id2label.values())
        print(f"[SignSense] Model loaded. Classes ({len(self.labels)}): {self.labels[:5]}...")

        # Stability buffer — last N raw letter predictions
        self._buf: deque = deque(maxlen=STABILITY_FRAMES)

    def predict(self, frame_bgr: np.ndarray) -> InferenceResult:
        """
        Full pipeline:
          1. Smart-crop to the hand region
          2. Run HuggingFace classification
          3. Apply confidence floor
          4. Apply temporal stability (only accept if same letter N frames in a row)
        """
        t0 = time.perf_counter()

        try:
            # 1. Crop
            crop = _smart_crop(frame_bgr)

            # 2. Classify
            rgb     = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
            pil_img = Image.fromarray(rgb)
            results = self._pipe(pil_img, top_k=1)
            top     = results[0]

            raw_label = top["label"]          # e.g. "A"
            score     = float(top["score"])

            # Normalise — model may return "Letter A" or just "A"
            letter_raw = raw_label.strip().upper().split()[-1] if raw_label else None

            try:
                idx = self.labels.index(raw_label)
            except ValueError:
                idx = None

            latency_ms = int((time.perf_counter() - t0) * 1000)

            # 3. Confidence floor — frame doesn't count toward stability
            if score < self.threshold:
                self._buf.clear()          # reset stability on low-confidence frame
                return InferenceResult(
                    detected=True, letter=None, index=None,
                    confidence=score, latency_ms=latency_ms
                )

            # 4. Temporal stability — add to rolling buffer
            self._buf.append(letter_raw)

            # Only accept if buffer is full AND all entries are the same letter
            if len(self._buf) == STABILITY_FRAMES and len(set(self._buf)) == 1:
                stable_letter = letter_raw
            else:
                stable_letter = None      # still building consensus — don't emit yet

            return InferenceResult(
                detected=True,
                letter=stable_letter,
                index=idx if stable_letter else None,
                confidence=score,
                latency_ms=latency_ms,
            )

        except Exception as e:
            latency_ms = int((time.perf_counter() - t0) * 1000)
            return InferenceResult(detected=False, letter=None, index=None,
                                   confidence=0.0, latency_ms=latency_ms)

    def reset_buffer(self):
        """Called when the session is cleared."""
        self._buf.clear()
