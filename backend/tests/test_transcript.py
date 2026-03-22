import time
from unittest.mock import patch
from transcript import TranscriptEngine

def test_word_boundary_inserted():
    t = TranscriptEngine()
    t.add_letter("H")
    # Simulate 1.6s silence
    t.last_letter_ts = time.time() - 1.6
    t.add_letter("I")
    assert " " in t.to_string()
