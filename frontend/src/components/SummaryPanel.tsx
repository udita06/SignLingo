export default function SummaryPanel({ summary, updatedAt, onDownloadTxt, onDownloadPdf, onClear }:
  { summary: string, updatedAt: string, onDownloadTxt: ()=>void, onDownloadPdf: ()=>void, onClear: ()=>void }) {
  const empty = !summary.trim()
  return (
    <div className="bg-gray-900 rounded-xl p-5 flex flex-col gap-3 flex-1">
      <h2 className="text-lg font-semibold text-white">Summary</h2>
      <textarea readOnly value={summary} placeholder="Summary will appear here automatically…"
        className="flex-1 bg-gray-800 text-gray-100 rounded-lg p-3 resize-none text-sm"
        aria-label="Session summary" />
      {updatedAt && (
        <p className="text-xs text-gray-500">
          Last updated: {new Date(updatedAt).toLocaleTimeString()}
        </p>
      )}
      <div className="flex gap-2 flex-wrap">
        <button onClick={onDownloadTxt} disabled={empty} aria-disabled={empty}
          title={empty ? 'No summary yet' : 'Download as .txt'}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 rounded-lg text-sm">
          Download .txt
        </button>
        <button onClick={onDownloadPdf} disabled={empty} aria-disabled={empty}
          title={empty ? 'No summary yet' : 'Download as .pdf'}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 rounded-lg text-sm">
          Download .pdf
        </button>
        <button onClick={onClear}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm ml-auto">
          Clear Session
        </button>
      </div>
    </div>
  )
}
