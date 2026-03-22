export default function LetterBadge({ letter, confidence }: { letter: string|null, confidence: number }) {
  return (
    <div className="bg-gray-900 rounded-xl p-4 flex items-center gap-4" aria-live="polite">
      <span className="text-7xl font-bold text-blue-400 w-24 text-center">
        {letter ?? '—'}
      </span>
      <div className="flex-1">
        <p className="text-sm text-gray-400 mb-1">Confidence</p>
        <div className="h-3 bg-gray-700 rounded-full overflow-hidden" role="progressbar"
             aria-valuenow={Math.round(confidence*100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-blue-500 transition-all duration-150"
               style={{ width: `${confidence * 100}%` }} />
        </div>
        <p className="text-xs text-gray-400 mt-1">{(confidence * 100).toFixed(1)}%</p>
      </div>
    </div>
  )
}
