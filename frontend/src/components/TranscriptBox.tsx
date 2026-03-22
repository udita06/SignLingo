export default function TranscriptBox({ transcript }: { transcript: string }) {
  return (
    <div className="bg-gray-900 rounded-xl p-4 flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Live Transcript</h2>
      <div className="bg-gray-800 p-3 rounded-lg min-h-[100px] text-gray-100 text-lg shadow-inner">
        {transcript || <span className="text-gray-500 italic">Waiting for signs...</span>}
      </div>
    </div>
  )
}
