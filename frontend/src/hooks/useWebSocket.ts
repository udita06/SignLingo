import { useEffect, useRef, useCallback } from 'react'

type MsgHandler    = (msg: object) => void
type StatusHandler = (s: 'connecting' | 'open' | 'closed') => void

const MAX_RETRIES = 5
const BASE_DELAY  = 500

export function useWebSocket(
  sessionId: string,
  onMessage: MsgHandler,
  onStatus?: StatusHandler
) {
  const wsRef   = useRef<WebSocket | null>(null)
  const retries = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const connect = useCallback(() => {
    onStatus?.('connecting')
    const ws = new WebSocket(`ws://127.0.0.1:8000/ws/${sessionId}`)
    wsRef.current = ws

    ws.onmessage = e => {
      try { onMessage(JSON.parse(e.data)) } catch {}
    }

    ws.onopen = () => {
      retries.current = 0
      onStatus?.('open')
    }

    ws.onclose = () => {
      onStatus?.('closed')
      if (retries.current >= MAX_RETRIES) return
      const delay = Math.min(BASE_DELAY * 2 ** retries.current, 8000)
      retries.current++
      timerRef.current = setTimeout(connect, delay)
    }
  }, [sessionId, onMessage, onStatus])

  useEffect(() => {
    connect()
    return () => {
      clearTimeout(timerRef.current)
      wsRef.current?.close()
    }
  }, [connect])

  const send = useCallback((msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN)
      wsRef.current.send(JSON.stringify(msg))
  }, [])

  return { send, wsRef }
}
