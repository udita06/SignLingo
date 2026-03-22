import numpy as np
from inference import ASLInferenceEngine

def test_low_confidence_suppressed(tmp_path, monkeypatch):
    engine = ASLInferenceEngine.__new__(ASLInferenceEngine)
    engine.threshold = 0.50
    engine.labels    = [chr(i) for i in range(65, 94)]  # A..Z + 3
    from collections import deque
    engine._buffer   = deque(maxlen=5)

    # Inject a predict call that returns low-confidence result
    import numpy as np
    low_probs = np.full(29, 1/29, dtype=np.float32)

    class FakeInterp:
        def set_tensor(self, *a): pass
        def invoke(self): pass
        def get_tensor(self, *a): return [low_probs]

    engine.interp  = FakeInterp()
    engine.inp_idx = 0
    engine.out_idx = 0

    result = engine.predict([0.0] * 63)
    assert result.letter is None
    assert result.detected is True
