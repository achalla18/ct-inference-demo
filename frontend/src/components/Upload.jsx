import { useState, useRef, useCallback } from 'react'

const ORGAN_COLORS = {
  Liver: '#E67E22', Spleen: '#E74C3C', 'Left Kidney': '#9B59B6',
  'Right Kidney': '#3498DB', Aorta: '#FF4757', Pancreas: '#F39C12',
  Stomach: '#2ECC71', Gallbladder: '#1ABC9C', Postcava: '#74B9FF',
}

const fmtSize = (b) => b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e3).toFixed(0)} KB`

export default function Upload({ onUpload }) {
  const [file, setFile] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const handleFile = (f) => {
    if (!f) return
    if (!f.name.endsWith('.nii') && !f.name.endsWith('.nii.gz')) {
      setError('Only .nii and .nii.gz files are supported.')
      return
    }
    setError('')
    setFile(f)
  }

  const onDrop = useCallback((e) => {
    e.preventDefault()
    setDragOver(false)
    handleFile(e.dataTransfer.files[0])
  }, [])

  const handleSubmit = async () => {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const text = await res.text()
      const data = text ? JSON.parse(text) : {}
      if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`)
      onUpload(data.job_id)
    } catch (e) {
      setError(e.message)
      setUploading(false)
    }
  }

  return (
    <div className="upload-page">
      <div className="upload-hero">
        <h1>AI-Powered <span>CT Segmentation</span></h1>
        <p>Upload a CT scan and the SuPreM model will automatically segment your abdominal organs.</p>
      </div>

      {/* File drop / select */}
      {!file ? (
        <div
          className={`dropzone ${dragOver ? 'drag-over' : ''}`}
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onClick={() => inputRef.current.click()}
        >
          <span className="dropzone-icon"></span>
          <h2>Drop your CT scan here</h2>
          <p>or click to browse</p>
          <span className="dropzone-btn">Select File</span>
          <p className="file-formats">.nii · .nii.gz</p>
          <input ref={inputRef} type="file" accept=".nii,.nii.gz,application/gzip" hidden onChange={e => handleFile(e.target.files[0])} />
        </div>
      ) : (
        <div className="file-selected">
          <span className="file-icon">📄</span>
          <div className="file-info">
            <div className="fname">{file.name}</div>
            <div className="fsize">{fmtSize(file.size)}</div>
          </div>
          <button className="file-remove" onClick={() => setFile(null)}>Remove</button>
        </div>
      )}

      {error && <p className="upload-error">{error}</p>}

      <button className="upload-submit" disabled={!file || uploading} onClick={handleSubmit}>
        {uploading ? <><span className="spinner" />Uploading...</> : 'Run Analysis'}
      </button>

      {/* Organs the model can detect */}
      <div className="model-info">
        <h3>Detectable Organs</h3>
        <div className="organ-chips">
          {Object.entries(ORGAN_COLORS).map(([name, color]) => (
            <div key={name} className="organ-chip">
              <div className="organ-dot" style={{ background: color }} />
              {name}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
