import numpy as np
import cv2
from dataclasses import dataclass
from typing import Optional

@dataclass
class HandResult:
    """Wraps the decoded frame so the backend can pass it to inference."""
    detected: bool          # always True when a frame is present
    frame_bgr: Optional[np.ndarray] = None  # the raw decoded BGR frame


class HandDetector:
    """
    No longer does landmark extraction — the HuggingFace model works directly
    on the full image frame so we just pass it through.
    """
    def __init__(self):
        pass

    def process_frame(self, frame_bgr: np.ndarray) -> HandResult:
        """Return the frame as-is; the model will classify the whole image."""
        if frame_bgr is None or frame_bgr.size == 0:
            return HandResult(detected=False)
        return HandResult(detected=True, frame_bgr=frame_bgr)

    def close(self):
        pass
