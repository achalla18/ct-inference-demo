import { useEffect, useRef, useState } from 'react'
import { Niivue } from '@niivue/niivue'

const ORGANS = {
  aorta:        { label: 'Aorta',        color: '#FF4757' },
  gall_bladder: { label: 'Gallbladder',  color: '#1ABC9C' },
  kidney_left:  { label: 'Left Kidney',  color: '#9B59B6' },
  kidney_right: { label: 'Right Kidney', color: '#3498DB' },
  liver:        { label: 'Liver',        color: '#E67E22' },
  pancreas:     { label: 'Pancreas',     color: '#F39C12' },
  postcava:     { label: 'Postcava',     color: '#74B9FF' },
  spleen:       { label: 'Spleen',       color: '#E74C3C' },
  stomach:      { label: 'Stomach',      color: '#2ECC71' },
}

const VIEWS = ['multiplanar', 'axial', 'sagittal', 'coronal', '3d']

export default function ResultsViewer({ jobId, jobData, onReset }) {
  const canvasRef = useRef(null)
  const nvRef = useRef(null)
  const [viewMode, setViewMode] = useState('multiplanar')
  const [showOverlay, setShowOverlay] = useState(true)
  const [opacity, setOpacity] = useState(70)
  const [loading, setLoading] = useState(true)
  const [selectedOrgan, setSelectedOrgan] = useState(null)

  // Load CT and overlay volumes
  useEffect(() => {
    if (!canvasRef.current) return
    let nv

    const init = async () => {
      nv = new Niivue({ show3Dcrosshair: true, backColor: [0.02, 0.03, 0.06, 1] })
      nvRef.current = nv
      await nv.attachToCanvas(canvasRef.current)
      nv.setSliceType(nv.sliceTypeMultiplanar)
      try {
        await nv.loadVolumes([{ url: `/api/files/${jobId}/ct.nii.gz`, colormap: 'gray', opacity: 1 }])
        await nv.addVolume({ url: `/api/files/${jobId}/combined_labels.nii.gz`, colormap: 'random256', opacity: opacity / 100 })
      } catch (e) {
        console.error('NiiVue load error', e)
      }
      setLoading(false)
    }

    init()
  }, [jobId])

  useEffect(() => {
    const nv = nvRef.current
    if (!nv) return
    const types = {
      multiplanar: nv.sliceTypeMultiplanar,
      axial: nv.sliceTypeAxial,
      sagittal: nv.sliceTypeSagittal,
      coronal: nv.sliceTypeCoronal,
      '3d': nv.sliceTypeRender,
    }
    nv.setSliceType(types[viewMode])
  }, [viewMode])

  useEffect(() => {
    const nv = nvRef.current
    if (!nv || nv.volumes.length < 2) return
    nv.setOpacity(1, showOverlay ? opacity / 100 : 0)
    nv.updateGLVolume()
  }, [showOverlay, opacity])

  const organs = jobData?.organs || []

  return (
    <div className="results-page">
      <aside className="results-sidebar">
        <div className="sidebar-section">
          <h3>Segmented Organs</h3>
          {organs.length === 0
            ? <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No organs detected.</p>
            : organs.map(id => {
                const o = ORGANS[id] || { label: id, color: '#888' }
                return (
                  <div
                    key={id}
                    className={`organ-item ${selectedOrgan === id ? 'selected' : ''}`}
                    onClick={() => setSelectedOrgan(selectedOrgan === id ? null : id)}
                  >
                    <div className="organ-dot-lg" style={{ background: o.color }} />
                    <span className="organ-label">{o.label}</span>
                    <span className="organ-check">✓</span>
                  </div>
                )
              })
          }
        </div>

        <div className="sidebar-section">
          <h3>View</h3>
          <div className="view-mode-grid">
            {VIEWS.map(v => (
              <button
                key={v}
                className={`view-mode-btn ${viewMode === v ? 'active' : ''}`}
                onClick={() => setViewMode(v)}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-section">
          <h3>Overlay</h3>
          <label className="toggle-row" style={{ marginBottom: '14px' }}>
            <input type="checkbox" checked={showOverlay} onChange={e => setShowOverlay(e.target.checked)} />
            Show segmentation
          </label>
          <div className="slider-row">
            <div className="slider-label"><span>Opacity</span><span>{opacity}%</span></div>
            <input type="range" min={0} max={100} value={opacity} onChange={e => setOpacity(+e.target.value)} />
          </div>
        </div>

        <div className="sidebar-footer">
          <button className="back-btn" onClick={onReset}>← Upload New Scan</button>
        </div>
      </aside>

      <div className="viewer-area">
        <canvas ref={canvasRef} className="niivue-canvas" />
        {loading && (
          <div className="viewer-loading">
            <div className="big-spinner" />
            <p>Loading viewer...</p>
          </div>
        )}
      </div>
    </div>
  )
}
