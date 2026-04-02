import { useState } from 'react'
import Upload from './components/Upload.jsx'
import InferenceProgress from './components/InferenceProgress.jsx'
import ResultsViewer from './components/ResultsViewer.jsx'

export default function App() {
  const [screen, setScreen] = useState('upload')
  const [jobId, setJobId] = useState(null)
  const [jobData, setJobData] = useState(null)

  const handleUpload = (id) => { setJobId(id); setScreen('inference') }
  const handleComplete = (data) => { setJobData(data); setScreen('results') }
  const handleReset = () => { setJobId(null); setJobData(null); setScreen('upload') }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <div className="logo"><span>CT<strong>Analyze</strong></span></div>
          <nav className="steps-nav">
            <div className={`step-badge ${screen === 'upload' ? 'active' : 'done'}`}>
              <span className="step-num">{screen !== 'upload' ? '✓' : '1'}</span>
              <span>Upload</span>
            </div>
            <span className="step-arrow">›</span>
            <div className={`step-badge ${screen === 'inference' ? 'active' : screen === 'results' ? 'done' : ''}`}>
              <span className="step-num">{screen === 'results' ? '✓' : '2'}</span>
              <span>Analyze</span>
            </div>
            <span className="step-arrow">›</span>
            <div className={`step-badge ${screen === 'results' ? 'active' : ''}`}>
              <span className="step-num">3</span>
              <span>Results</span>
            </div>
          </nav>
          <div className="powered-by">Powered by <a href="https://huggingface.co/qicq1c/SuPreM" target="_blank" rel="noreferrer">SuPreM</a></div>
        </div>
      </header>
      <main className="main-content">
        {screen === 'upload'    && <Upload onUpload={handleUpload} />}
        {screen === 'inference' && <InferenceProgress jobId={jobId} onComplete={handleComplete} />}
        {screen === 'results'   && <ResultsViewer jobId={jobId} jobData={jobData} onReset={handleReset} />}
      </main>
    </div>
  )
}
