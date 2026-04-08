import { useEffect, useRef, useState } from 'react'

export default function InferenceProgress({ jobId, onComplete }) {
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('starting')
  const [logs, setLogs] = useState([])
  const logRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    const start = async () => {
      try {
        const res = await fetch(`/api/inference/${jobId}`, { method: 'POST' })
        if (!res.ok && res.status !== 400) throw new Error('Failed to start inference')
      } catch (e) {
        setLogs(l => [...l, `Error: ${e.message}`])
        return
      }

      const es = new EventSource(`/api/status/${jobId}/stream`)
      es.onmessage = (e) => {
        if (cancelled) { es.close(); return }
        const d = JSON.parse(e.data)
        if (d.error) { es.close(); return }
        setProgress(d.progress)
        setStatus(d.status)
        if (d.new_logs?.length) setLogs(l => [...l, ...d.new_logs])
        if (d.status === 'completed' || d.status === 'error') {
          es.close()
          if (d.status === 'completed') setTimeout(() => onComplete({ organs: d.organs }), 800)
        }
      }
      es.onerror = () => es.close()
    }

    start()
    return () => { cancelled = true }
  }, [jobId])

  // Auto-scroll log to bottom
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  const statusLabel = {
    starting:  'Getting ready...',
    running:   'Running inference...',
    completed: 'Done — loading results',
    error:     'Something went wrong',
  }[status] ?? 'Working...'

  const logClass = (line) => {
    if (line.toLowerCase().includes('error')) return 'error'
    if (line.toLowerCase().includes('done') || line.toLowerCase().includes('complet')) return 'success'
    if (line.startsWith('Starting') || line.startsWith('Running')) return 'info'
    return ''
  }

  return (
    <div className="inference-page">
      <div className="inference-card">
        <div className="inference-header">
          <h2>
            {status !== 'completed' && status !== 'error' && <span className="spinner" />}
            {statusLabel}
          </h2>
          <p>Job ID: <code>{jobId}</code></p>
        </div>

        <div className="progress-section">
          <div className="progress-bar-bg">
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="progress-pct">{progress}%</div>

          <div className="log-box" ref={logRef}>
            {logs.length === 0
              ? <div className="log-line">Waiting for output...</div>
              : logs.map((line, i) => (
                  <div key={i} className={`log-line ${logClass(line)}`}>{line}</div>
                ))
            }
          </div>
        </div>
      </div>
    </div>
  )
}
