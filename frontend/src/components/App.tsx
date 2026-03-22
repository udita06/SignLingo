import { useRef, useState, useCallback } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useWebSocket } from '../hooks/useWebSocket'
import { useCamera }    from '../hooks/useCamera'
import { downloadTxt, downloadPdf } from '../utils/download'

const SESSION_ID = uuidv4()

export default function App() {
  const videoRef                    = useRef<HTMLVideoElement | null>(null)
  const [letter, setLetter]         = useState<string | null>(null)
  const [confidence, setConf]       = useState(0)
  const [transcript, setTranscript] = useState('')
  const [summary, setSummary]       = useState('')
  const [wsStatus, setWsStatus]     = useState<'connecting'|'open'|'closed'>('connecting')
  const [latency, setLatency]       = useState<number | null>(null)

  const handleMessage = useCallback((msg: any) => {
    if (msg.type === 'inference') {
      setLetter(msg.letter ?? null)
      setConf(msg.confidence ?? 0)
      setTranscript(msg.transcript ?? '')
      if (msg.latency_ms != null) setLatency(msg.latency_ms)
    } else if (msg.type === 'summary') {
      setSummary(msg.text)
    }
  }, [])

  const handleStatus = useCallback((s: 'connecting'|'open'|'closed') => setWsStatus(s), [])
  const { send } = useWebSocket(SESSION_ID, handleMessage, handleStatus)

  const onFrame = useCallback((b64: string) => {
    send({ type: 'frame', session_id: SESSION_ID, data: b64, timestamp: Date.now() })
  }, [send])

  const { startCapture, stopCapture } = useCamera(videoRef, onFrame)

  const handleClear = () => {
    send({ type: 'control', action: 'clear_session' })
    setSummary('')
    setTranscript('')
    setLetter(null)
  }

  const statusColor = wsStatus === 'open' ? '#22c55e' : wsStatus === 'connecting' ? '#f59e0b' : '#ef4444'
  const statusText  = wsStatus === 'open' ? 'Connected' : wsStatus === 'connecting' ? 'Connecting…' : 'Disconnected'
  const confPct = Math.round(confidence * 100)

  return (
    <div style={{ minHeight: '100vh', background: '#fff', color: '#111', fontFamily: "'Segoe UI', system-ui, sans-serif", display: 'flex', flexDirection: 'column' }}>

      {/* Header */}
      <header style={{ borderBottom: '1px solid #e5e5e5', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 18, fontWeight: 800 }}>✋ SignSense</span>
        <span style={{ fontSize: 12, color: '#888', fontWeight: 400 }}>ASL Detector</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#555', padding: '4px 10px', border: '1px solid #e5e5e5', borderRadius: 20 }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor, display: 'inline-block' }}></span>
          {statusText}
        </div>
        {latency != null && (
          <span style={{ fontSize: 11, color: '#bbb' }}>{latency}ms</span>
        )}
      </header>

      <main style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>

        {/* LEFT — Camera */}
        <section style={{ borderRight: '1px solid #e5e5e5', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, color: '#888', marginBottom: 8 }}>Live Camera</p>
            <div style={{ background: '#f5f5f5', border: '1px solid #e5e5e5', borderRadius: 8, aspectRatio: '4/3', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
              <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', display: 'block' }} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button onClick={startCapture} style={{ flex: 1, padding: '8px', border: '1.5px solid #111', borderRadius: 6, background: '#111', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Start Camera
              </button>
              <button onClick={stopCapture} style={{ flex: 1, padding: '8px', border: '1.5px solid #111', borderRadius: 6, background: '#fff', color: '#111', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Stop
              </button>
            </div>
          </div>

          {/* Current Letter */}
          <div>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, color: '#888', marginBottom: 8 }}>Detected Sign</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 72, height: 72, border: `2px solid ${letter ? '#111' : '#e5e5e5'}`, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, fontWeight: 900, color: '#111', background: '#fafafa', flexShrink: 0, transition: 'border-color 0.15s' }}>
                {letter ?? '—'}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#555', marginBottom: 5 }}>
                  <span>Confidence</span><span>{confPct}%</span>
                </div>
                <div style={{ height: 4, background: '#e5e5e5', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: '#111', width: `${confPct}%`, transition: 'width 0.2s', borderRadius: 4 }} />
                </div>
                {confPct > 0 && confPct < 40 && (
                  <div style={{ fontSize: 10, color: '#d97706', marginTop: 4 }}>
                    Hand visible but conf &lt; 40% — bring sign closer &amp; centered
                  </div>
                )}
              </div>
            </div>
            <div style={{ background: '#f9f9f9', border: '1px solid #e5e5e5', borderRadius: 8, padding: '10px 14px', fontSize: 11, color: '#555', lineHeight: 1.7 }}>
              <strong style={{ color: '#111', display: 'block', marginBottom: 2 }}>📸 Tips for detection:</strong>
              • Center your hand in frame, square-on to camera<br/>
              • Hold each sign steady for ~1 second<br/>
              • Good lighting, avoid silhouettes<br/>
              • Keep hand 40–60 cm from camera
            </div>
          </div>

          {/* Transcript */}
          <div>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, color: '#888', marginBottom: 8 }}>Live Transcript</p>
            <div style={{ background: '#f9f9f9', border: '1px solid #e5e5e5', borderRadius: 8, padding: '10px 12px', minHeight: 48, fontSize: 16, letterSpacing: 2, wordBreak: 'break-all', color: transcript ? '#111' : '#bbb', fontStyle: transcript ? 'normal' : 'italic', fontWeight: transcript ? 700 : 400 }}>
              {transcript || 'Waiting for signs…'}
            </div>
          </div>
        </section>

        {/* RIGHT — Summary */}
        <section style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, color: '#888', marginBottom: 8 }}>AI Summary</p>
            <textarea
              value={summary}
              readOnly
              placeholder="Summary will appear here after enough signs are detected…"
              style={{ width: '100%', minHeight: 180, background: '#f9f9f9', border: '1px solid #e5e5e5', borderRadius: 8, padding: '10px 12px', fontSize: 13, color: summary ? '#111' : '#bbb', fontStyle: summary ? 'normal' : 'italic', resize: 'vertical', fontFamily: 'inherit', outline: 'none' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, color: '#888' }}>Export</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => downloadTxt(summary || transcript)} style={{ flex: 1, padding: '8px', border: '1.5px solid #111', borderRadius: 6, background: '#fff', color: '#111', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Download .txt
              </button>
              <button onClick={() => downloadPdf(summary || transcript)} style={{ flex: 1, padding: '8px', border: '1.5px solid #111', borderRadius: 6, background: '#fff', color: '#111', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Download .pdf
              </button>
            </div>
            <button onClick={handleClear} style={{ padding: '8px', border: '1.5px solid #111', borderRadius: 6, background: '#111', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              Clear Session
            </button>
          </div>

          {/* How to use */}
          <div style={{ marginTop: 'auto', padding: '12px', background: '#f9f9f9', border: '1px solid #e5e5e5', borderRadius: 8, fontSize: 11, color: '#555', lineHeight: 1.6 }}>
            <strong style={{ display: 'block', marginBottom: 4, color: '#111' }}>How to use</strong>
            1. Make sure backend is running on port 8000<br/>
            2. Click <strong>Start Camera</strong> and allow access<br/>
            3. Sign ASL letters — transcript updates live<br/>
            4. Export or copy your session when done
          </div>
        </section>
      </main>
    </div>
  )
}
