import asyncio, base64, json, logging, os, time, uuid
from datetime import datetime, timezone
from typing import Optional

import cv2, numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from starlette.websockets import WebSocketState

from inference         import ASLInferenceEngine
from mediapipe_handler import HandDetector
from transcript        import TranscriptEngine
from summariser        import summarise, SUMMARY_WORD_TRIGGER

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("signsense")

WS_MAX_CLIENTS       = int(os.getenv("WS_MAX_CLIENTS", 10))
FRAME_MAX_KB         = int(os.getenv("FRAME_PAYLOAD_MAX_KB", 512))
CONFIDENCE_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", 0.15))  # lowered for HuggingFace model
INFERENCE_FPS_CAP    = int(os.getenv("INFERENCE_FPS_CAP", 2))          # max 2 inferences/sec on CPU

app = FastAPI(title="SignSense API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# ── Engine loaded once at startup ─────────────────────────────
engine   = ASLInferenceEngine("models", confidence_threshold=CONFIDENCE_THRESHOLD)
sessions: dict[str, dict] = {}

@app.get("/health")
def health():
    return {"status": "ok", "version": "1.0", "active_sessions": len(sessions)}

@app.get("/model/info")
def model_info():
    return {
        "model_type":  "huggingface",
        "model_name":  "prithivMLmods/Alphabet-Sign-Language-Detection",
        "classes":     engine.labels,
        "threshold":   CONFIDENCE_THRESHOLD,
    }

@app.websocket("/ws/{session_id}")
async def websocket_endpoint(ws: WebSocket, session_id: str):
    if len(sessions) >= WS_MAX_CLIENTS:
        await ws.close(code=1008)
        return

    await ws.accept()
    detector   = HandDetector()
    transcript = TranscriptEngine()
    sessions[session_id] = {"connected_at": time.time()}
    words_since_summary  = 0
    last_inference_at    = 0.0      # frame-rate limiter
    inference_interval   = 1.0 / INFERENCE_FPS_CAP

    logger.info(f"Session started: {session_id}")

    async def push(payload: dict):
        if ws.client_state == WebSocketState.CONNECTED:
            try:
                await ws.send_text(json.dumps(payload))
            except Exception:
                pass

    async def run_summary(text: str):
        try:
            summary_text, source = await summarise(text)
            await push({
                "type":         "summary",
                "text":         summary_text,
                "word_count":   transcript.word_count(),
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "source":       source,
            })
        except Exception as e:
            logger.warning(f"[{session_id}] Summary error: {e}")

    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)

            # ── Control messages ──────────────────────────────
            if msg.get("type") == "control":
                action = msg.get("action")
                if action == "clear_session":
                    transcript.clear()
                    words_since_summary = 0
                    engine.reset_buffer()
                    await push({"type": "inference", "detected": False,
                                "letter": None, "index": None, "confidence": 0,
                                "transcript": "", "latency_ms": 0})
                elif action == "ping":
                    await push({"type": "pong"})
                continue

            # ── Frame messages ────────────────────────────────
            if msg.get("type") != "frame":
                continue

            # ── Rate-limit inference to avoid blocking the event loop ──
            now = time.monotonic()
            if now - last_inference_at < inference_interval:
                # Skip this frame — inference still cooling down
                continue
            last_inference_at = now

            data_b64 = msg.get("data", "")
            if len(data_b64) > FRAME_MAX_KB * 1024 * 4 / 3:
                await ws.close(code=1009)
                break

            # ── Decode frame ─────────────────────────────────
            try:
                img_bytes = base64.b64decode(data_b64)
                arr       = np.frombuffer(img_bytes, np.uint8)
                frame     = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                if frame is None:
                    raise ValueError("imdecode returned None")
            except Exception as e:
                logger.warning(f"[{session_id}] Bad frame: {e}")
                continue

            hand = detector.process_frame(frame)
            if not hand.detected:
                current = transcript.record_no_detection()
                await push({"type": "inference", "detected": False,
                            "letter": None, "index": None, "confidence": 0.0,
                            "transcript": current, "latency_ms": 0})
                continue

            # ── Run inference in thread pool (non-blocking) ───
            try:
                result = await asyncio.to_thread(engine.predict, hand.frame_bgr)
            except Exception as e:
                logger.exception(f"[{session_id}] Inference error: {e}")
                continue

            logger.info(f"[{session_id}] letter={result.letter} conf={result.confidence:.2f} latency={result.latency_ms}ms")

            # ── Update transcript ─────────────────────────────
            if result.letter:
                current = transcript.add_letter(result.letter)
                words_since_summary = transcript.word_count()
            else:
                current = transcript.to_string()

            await push({
                "type":       "inference",
                "detected":   result.detected,
                "letter":     result.letter,
                "index":      result.index,
                "confidence": round(result.confidence, 4),
                "transcript": current,
                "latency_ms": result.latency_ms,
            })

            # ── Auto-summarise ────────────────────────────────
            if words_since_summary >= SUMMARY_WORD_TRIGGER and current.strip():
                words_since_summary = 0
                asyncio.create_task(run_summary(current))

    except WebSocketDisconnect:
        logger.info(f"Session disconnected: {session_id}")
    except Exception as e:
        logger.exception(f"[{session_id}] Unexpected error: {e}")
    finally:
        detector.close()
        sessions.pop(session_id, None)
