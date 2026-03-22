import { useRef, useCallback } from 'react'

export function useCamera(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  onFrame: (blob: string) => void,
  fps = 3   // match CPU inference speed (~500ms/frame)
) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const canvasRef   = useRef(document.createElement('canvas'))

  const startCapture = useCallback(async () => {
    // Start camera stream first
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' }
      })
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch (err: any) {
      const msg = err.name === 'NotAllowedError' ? 'Camera access denied — allow in browser & reload'
        : err.name === 'NotFoundError' ? 'No camera found'
        : err.name === 'NotReadableError' ? 'Camera in use by another app — close it and retry'
        : `Camera error: ${err.message}`
      alert(msg)
      return
    }
    // Wait for video to be ready then start capture loop
    intervalRef.current = setInterval(() => {
      const video = videoRef.current
      if (!video || video.readyState < 2) return
      const cvs = canvasRef.current
      cvs.width  = video.videoWidth  || 640
      cvs.height = video.videoHeight || 480
      cvs.getContext('2d')!.drawImage(video, 0, 0)
      onFrame(cvs.toDataURL('image/jpeg', 0.6).split(',')[1])
    }, Math.round(1000 / fps))
  }, [videoRef, onFrame, fps])

  const stopCapture = useCallback(() => {
    clearInterval(intervalRef.current)
    if (videoRef.current?.srcObject) {
      ;(videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop())
      videoRef.current.srcObject = null
    }
  }, [videoRef])

  return { startCapture, stopCapture }
}
