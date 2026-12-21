import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const RAMP = '  .,:;irsXA253hMHGS#9B&@'
type RenderSettings = { columns: number; contrast: number; brightness: number; invert: boolean; color: boolean }

function App() {
  const [imageUrl, setImageUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [ascii, setAscii] = useState('')
  const [settings, setSettings] = useState<RenderSettings>({ columns: 112, contrast: 1.15, brightness: 0, invert: false, color: false })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Upload a photo to begin')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl) }, [imageUrl])

  const renderAscii = (url: string, opts: RenderSettings) => {
    const image = new Image()
    image.onload = () => {
      const width = opts.columns
      const height = Math.max(1, Math.round(width * image.height / image.width * 0.48))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(image, 0, 0, width, height)
      const pixels = ctx.getImageData(0, 0, width, height).data
      let output = ''
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4
          let lum = (pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722) / 255
          lum = Math.max(0, Math.min(1, (lum - 0.5) * opts.contrast + 0.5 + opts.brightness / 100))
          if (opts.invert) lum = 1 - lum
          output += RAMP[Math.min(RAMP.length - 1, Math.floor(lum * (RAMP.length - 1)))]
        }
        output += '\n'
      }
      setAscii(output)
      setMessage('Your image is ready')
    }
    image.onerror = () => setMessage('Could not read that image. Try another file.')
    image.src = url
  }

  useEffect(() => { if (imageUrl) renderAscii(imageUrl, settings) }, [imageUrl, settings])

  const handleFile = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setMessage('Please choose an image file'); return }
    if (file.size > 15 * 1024 * 1024) { setMessage('Image must be smaller than 15 MB'); return }
    setFileName(file.name)
    setImageUrl(URL.createObjectURL(file))
  }

  const downloadText = () => {
    const blob = new Blob([ascii], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'ascii-art.txt'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const downloadVideo = async () => {
    const canvas = canvasRef.current
    if (!canvas || !ascii) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    setBusy(true)
    setMessage('Recording your ASCII video…')
    const lines = ascii.split('\n').filter(Boolean)
    const fontSize = 10
    canvas.width = 1280
    canvas.height = Math.max(720, Math.ceil(lines.length * fontSize * 1.5 + 120))
    const draw = (frame: number) => {
      ctx.fillStyle = '#080b0a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#b7ff5a'
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillText('ASCII TALES  /  MADE FROM YOUR PHOTO', 42, 42)
      ctx.fillStyle = '#a9b5aa'
      ctx.font = `${fontSize}px "Courier New", monospace`
      const maxLines = Math.floor((canvas.height - 100) / 15)
      lines.slice(0, maxLines).forEach((line, i) => {
        ctx.fillStyle = i % 9 === Math.floor(frame / 5) % 9 ? '#e5ffbd' : '#a9c28d'
        ctx.fillText(line, 42, 82 + i * 15)
      })
      ctx.fillStyle = '#657264'
      ctx.font = '11px ui-monospace, monospace'
      ctx.fillText('A little story, written in pixels.', 42, canvas.height - 28)
    }
    const stream = canvas.captureStream(24)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: BlobPart[] = []
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'ascii-tales.webm'
      link.click()
      URL.revokeObjectURL(url)
      stream.getTracks().forEach(track => track.stop())
      setBusy(false)
      setMessage('Video exported · WebM format')
    }
    recorder.start()
    let frame = 0
    const interval = window.setInterval(() => {
      draw(frame++)
      if (frame >= 72) { window.clearInterval(interval); recorder.stop() }
    }, 1000 / 24)
  }

  const stats = useMemo(() => ascii ? { rows: ascii.split('\n').filter(Boolean).length, chars: ascii.replace(/\n/g, '').length } : null, [ascii])

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">A</span><span>ASCII<span className="brand-light">TALES</span></span></a>
        <span className="top-note"><i /> ALL PROCESSING HAPPENS ON YOUR DEVICE</span>
        <a className="github-link" href="https://github.com/SoumyaInfy/ascii_image" target="_blank" rel="noreferrer">GITHUB ↗</a>
      </header>

      <section className="hero">
        <div className="eyebrow"><span>01</span> YOUR PHOTO, REIMAGINED</div>
        <h1>Pixels become<br /><em>something personal.</em></h1>
        <p className="intro">Turn a favourite photo into a living piece of ASCII art.<br />Make it yours, then take it with you as a video.</p>
      </section>

      <section className="workspace">
        <aside className="control-panel">
          <div className="panel-heading"><span>THE STUDIO</span><span className="step-count">01 / 03</span></div>
          <button className="upload-zone" onClick={() => inputRef.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]) }}>
            <span className="upload-icon">↑</span>
            <strong>{fileName || 'Drop your image here'}</strong>
            <small>or browse files · JPG, PNG, WEBP · max 15 MB</small>
          </button>
          <input ref={inputRef} type="file" accept="image/*" hidden onChange={e => handleFile(e.target.files?.[0])} />
          <div className="control-group">
            <div className="control-title"><label htmlFor="density">CHARACTER DENSITY</label><output>{settings.columns} cols</output></div>
            <input id="density" type="range" min="48" max="160" value={settings.columns} onChange={e => setSettings(s => ({ ...s, columns: Number(e.target.value) }))} />
            <div className="range-labels"><span>LOW DETAIL</span><span>HIGH DETAIL</span></div>
          </div>
          <div className="control-group">
            <div className="control-title"><label htmlFor="contrast">CONTRAST</label><output>{settings.contrast.toFixed(2)}×</output></div>
            <input id="contrast" type="range" min="0.5" max="2" step="0.05" value={settings.contrast} onChange={e => setSettings(s => ({ ...s, contrast: Number(e.target.value) }))} />
          </div>
          <div className="control-group">
            <div className="control-title"><label htmlFor="brightness">BRIGHTNESS</label><output>{settings.brightness}</output></div>
            <input id="brightness" type="range" min="-40" max="40" value={settings.brightness} onChange={e => setSettings(s => ({ ...s, brightness: Number(e.target.value) }))} />
          </div>
          <label className="toggle-row"><span>INVERT CHARACTERS</span><input type="checkbox" checked={settings.invert} onChange={e => setSettings(s => ({ ...s, invert: e.target.checked }))} /><b /></label>
          <div className="panel-foot"><span className="status-dot" /> {message}</div>
        </aside>

        <section className="preview-panel">
          <div className="preview-toolbar"><div><span className="live-dot" /> LIVE PREVIEW</div><span>{stats ? `${stats.chars.toLocaleString()} CHARACTERS` : 'AWAITING IMAGE'}</span></div>
          <div className="preview-stage">
            {ascii ? <pre className={settings.color ? 'ascii-output colored' : 'ascii-output'}>{ascii}</pre> : <div className="empty-state"><div className="empty-glyph">A<span>✳</span></div><strong>Your canvas is waiting.</strong><p>Upload an image to see the transformation.</p></div>}
          </div>
          <div className="preview-caption"><span>{stats ? `${stats.rows} ROWS · ${settings.columns} COLUMNS` : 'A NEW WAY TO SEE YOUR PHOTOS'}</span><span>01 — ORIGINAL PIXELS</span></div>
          <div className="export-row">
            <button className="export-secondary" onClick={downloadText} disabled={!ascii}>↓ DOWNLOAD .TXT</button>
            <button className="export-primary" onClick={downloadVideo} disabled={!ascii || busy}>{busy ? 'RECORDING…' : '↓ EXPORT VIDEO'} <span>↗</span></button>
          </div>
          <p className="export-hint">Your video is rendered in your browser and saved as a WebM file.</p>
        </section>
      </section>
      <footer><span>ASCII TALES <span className="footer-muted">— A SMALL EXPERIMENT IN PIXELS & TYPE</span></span><span>MADE TO BE SHARED <span className="footer-star">✳</span></span></footer>
      <canvas ref={canvasRef} className="render-canvas" />
    </main>
  )
}
export default App
