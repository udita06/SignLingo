export default function StatusBar({ wsStatus }: { wsStatus: 'connecting'|'open'|'closed' }) {
  const statusColors = {
    connecting: 'bg-yellow-500',
    open: 'bg-green-500',
    closed: 'bg-red-500'
  }
  return (
    <header className="bg-gray-900 border-b border-gray-800 p-4 flex justify-between items-center px-6">
      <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-500">
        SignSense <span className="text-sm font-normal text-gray-400 bg-none ml-2">Hackathon Edition</span>
      </h1>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-400">Backend Status</span>
        <div className={`w-3 h-3 rounded-full ${statusColors[wsStatus]}`} title={wsStatus} />
      </div>
    </header>
  )
}
