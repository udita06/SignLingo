import time, os

WORD_BOUNDARY_MS = int(os.getenv("WORD_BOUNDARY_MS", 1500))

class TranscriptEngine:
    def __init__(self):
        self.letters: list[str] = []
        self.last_letter_ts: float = 0.0
        self._boundary_pending: bool = False

    def add_letter(self, letter: str) -> str:
        """Append letter; returns full transcript string."""
        now = time.time()
        # Insert space if silence gap exceeded
        if self.last_letter_ts and (now - self.last_letter_ts) * 1000 >= WORD_BOUNDARY_MS:
            self.letters.append(" ")
        self.letters.append(letter)
        self.last_letter_ts = now
        return self.to_string()

    def record_no_detection(self) -> str:
        """Called when no hand detected; tracks silence for word boundary."""
        # Boundary will be inserted on the next add_letter call
        return self.to_string()

    def to_string(self) -> str:
        return "".join(self.letters)

    def word_count(self) -> int:
        return len(self.to_string().split())

    def clear(self):
        self.letters.clear()
        self.last_letter_ts = 0.0
