export default function CameraPanel({ videoRef, landmarks, onStart, onStop }: {
  videoRef: React.RefObject<HTMLVideoElement>,
  landmarks: number[],
  onStart: () => void,
  onStop: () => void
}) {
  return (
    <div className="bg-gray-900 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold text-white">Live Camera</h2>
        <div className="flex gap-2">
          <button onClick={onStart} className="bg-green-600 hover:bg-green-500 px-3 py-1 rounded text-sm">Start Camera</button>
          <button onClick={onStop} className="bg-red-600 hover:bg-red-500 px-3 py-1 rounded text-sm">Stop</button>
        </div>
      </div>
      <div className="relative aspect-video bg-gray-950 rounded-lg overflow-hidden border border-gray-700">
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100" />
        {landmarks && landmarks.length > 0 && (
          <div className="absolute top-2 right-2 bg-blue-500 w-3 h-3 rounded-full animate-pulse" title="Hand Detected"></div>
        )}
      </div>
    </div>
  )
}
