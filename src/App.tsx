import { useEffect, useRef, useState } from 'react'
import './App.css'

type Point = { x: number; y: number; tx: number; ty: number; size: number; phase: number; color: string }
type Mode = 'idle' | 'forming' | 'portrait'

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const pointsRef = useRef<Point[]>([])
  const frameRef = useRef(0)
  const rafRef = useRef(0)
  const modeRef = useRef<Mode>('idle')
  const [photoName, setPhotoName] = useState('')
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('idle')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Choose a photograph to create your light portrait.')
  const [videoUrl, setVideoUrl] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const setScene = (next: Mode) => {
    modeRef.current = next
    setMode(next)
    frameRef.current = 0
  }

  const buildPortrait = (image: HTMLImageElement) => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Keep the photograph's natural proportions. The stage itself changes shape
    // instead of forcing every image into the same landscape rectangle.
    const scale = Math.min(1200 / image.naturalWidth, 1200 / image.naturalHeight)
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.width = width
    canvas.height = height
    const sample = document.createElement('canvas')
    const maxGrid = 178
    const columns = Math.max(70, Math.round(maxGrid * width / Math.max(width, height)))
    const rows = Math.max(70, Math.round(maxGrid * height / Math.max(width, height)))
    sample.width = columns
    sample.height = rows
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(image, 0, 0, columns, rows)
    const data = ctx.getImageData(0, 0, columns, rows).data
    const cellX = width / columns
    const cellY = height / rows
    const points: Point[] = []
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = (y * columns + x) * 4
        const alpha = data[i + 3] / 255
        if (alpha < .12) continue
        const r = data[i], g = data[i + 1], b = data[i + 2]
        const luminance = (r * .2126 + g * .7152 + b * .0722) / 255
        // Retain the source colours so faces, hair, clothes and backgrounds
        // remain distinguishable instead of becoming one gold silhouette.
        const color = `rgba(${r}, ${g}, ${b}, ${Math.max(.58, alpha)})`
        const detail = .9 + luminance * .55
        points.push({
          x: Math.random() * width,
          y: Math.random() * height,
          tx: (x + .5) * cellX,
          ty: (y + .5) * cellY,
          size: Math.max(1.05, Math.min(2.35, Math.min(cellX, cellY) * .34)) * detail,
          phase: Math.random() * Math.PI * 2,
          color,
        })
      }
    }
    pointsRef.current = points
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (!canvas.width || !canvas.height) { canvas.width = 1200; canvas.height = 675 }
    let alive = true
    const draw = () => {
      if (!alive) return
      const w = canvas.width, h = canvas.height
      const frame = frameRef.current++
      const current = modeRef.current
      ctx.fillStyle = 'rgba(4, 8, 17, 0.24)'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 80; i++) {
        const x = (i * 197 + 31) % w, y = (i * 113 + 17) % h
        ctx.fillStyle = 'rgba(220,232,248,.28)'
        ctx.fillRect(x, y, Math.max(1, w / 1200), Math.max(1, w / 1200))
      }
      const points = pointsRef.current
      points.forEach((p) => {
        const progress = current === 'forming' ? Math.min(1, frame / 105) : 1
        const tx = p.x + (p.tx - p.x) * progress
        const ty = p.y + (p.ty - p.y) * progress
        const x = current === 'forming' ? tx : p.x + (p.tx - p.x) * .16
        const y = current === 'forming' ? ty : p.y + (p.ty - p.y) * .16
        p.x = x
        p.y = y
        const shimmer = 1 + Math.sin(frame / 19 + p.phase) * .075
        ctx.beginPath()
        ctx.fillStyle = p.color
        ctx.shadowColor = p.color
        ctx.shadowBlur = Math.max(3, p.size * 3.2)
        ctx.arc(x, y, p.size * shimmer, 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.shadowBlur = 0
      if (current === 'forming' && frame >= 106) {
        modeRef.current = 'portrait'
        setMode('portrait')
        frameRef.current = 0
      }
      rafRef.current = requestAnimationFrame(draw)
    }
    ctx.fillStyle = '#040811'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    rafRef.current = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(rafRef.current) }
  }, [])

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])

  const upload = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setMessage('Please choose an image file.'); return }
    if (file.size > 12 * 1024 * 1024) { setMessage('Choose an image under 12 MB.'); return }
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      buildPortrait(image)
      setPhotoName(file.name)
      setReady(true)
      setVideoUrl('')
      setShowPreview(false)
      setScene('forming')
      setMessage('Your photograph is becoming a sky full of light.')
      URL.revokeObjectURL(url)
    }
    image.onerror = () => { URL.revokeObjectURL(url); setMessage('Could not read that image. Try another one.') }
    image.src = url
    // Allow choosing the same file again after a previous upload.
    if (fileRef.current) fileRef.current.value = ''
  }

  const recordVideo = () => {
    const canvas = canvasRef.current
    if (!canvas || !('MediaRecorder' in window)) { setMessage('Video recording is not supported in this browser.'); return }
    const stream = canvas.captureStream(30)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: BlobPart[] = []
    setBusy(true)
    setVideoUrl('')
    setShowPreview(false)
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' })
      setVideoUrl(URL.createObjectURL(blob))
      setShowPreview(true)
      setBusy(false)
      stream.getTracks().forEach(track => track.stop())
      setMessage('Your private video is ready to preview or save.')
    }
    recorder.start()
    window.setTimeout(() => recorder.stop(), 6000)
    setMessage('Recording your portrait as it glows in the night…')
  }

  const download = () => {
    if (!videoUrl) return
    const link = document.createElement('a')
    link.href = videoUrl
    link.download = 'skyshow.webm'
    link.click()
  }

  return (
    <main className="sky-app">
      <header className="sky-header">
        <a className="sky-logo" href="#">SKYSHOW<span> / A LIGHT SHOW FOR YOU</span></a>
        <span className="privacy"><i /> PHOTO STAYS ON THIS DEVICE</span>
      </header>
      <section className="sky-hero">
        <p className="eyebrow">A LITTLE MAGIC, MADE OF LIGHT</p>
        <h1>Make the night<br/><em>look up.</em></h1>
        <p className="subhead">Turn a photograph into a sky full of light.<br/>A tiny drone show, made just for the joy of seeing it.</p>
      </section>
      <section className="sky-workspace">
        <div className="stage-wrap">
          <div className="stage-top"><span><i/> LIVE SKY</span><span>{ready ? 'YOUR PORTRAIT' : 'WAITING FOR A PORTRAIT'}</span></div>
          <canvas ref={canvasRef} className="sky-canvas" />
          <div className="stage-caption">{mode === 'forming' ? 'LIGHTS GATHERING INTO YOUR PHOTOGRAPH' : mode === 'portrait' ? 'YOUR PHOTOGRAPH, MADE OF LIGHT' : 'A SKY FULL OF POSSIBILITY'}</div>
        </div>
        <aside className="sky-controls">
          <div className="control-kicker">01 / YOUR PHOTOGRAPH</div>
          <button className="upload-card" onClick={() => fileRef.current?.click()}>
            <span className="upload-plus">{ready ? '↻' : '＋'}</span>
            <strong>{photoName || 'Choose a photograph'}</strong>
            <small>JPG · PNG · WEBP · UP TO 12 MB</small>
          </button>
          <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={event => upload(event.target.files?.[0])}/>
          <p className="privacy-note">Your image is processed locally. It is never sent to a server. Upload another photo anytime.</p>
          <div className="control-kicker second">02 / YOUR LIGHT SHOW</div>
          <p className="show-description">Your photo transforms automatically into a constellation of coloured lights. The display adjusts to its original shape.</p>
          <button className="secondary-button record-button" onClick={recordVideo} disabled={!ready || busy}>◉ {busy ? 'RECORDING…' : 'RECORD THIS LIGHT SHOW'}</button>
          {showPreview && videoUrl && <div className="video-card"><div className="video-title">YOUR SHOW · VIDEO PREVIEW</div><video src={videoUrl} controls playsInline/><button className="download-button" onClick={download}>↓ DOWNLOAD VIDEO</button></div>}
          <p className="status">{message}</p>
        </aside>
      </section>
      <footer className="sky-footer"><span>SKYSHOW — PERSONAL LIGHT ART</span><span>MADE ENTIRELY ON YOUR DEVICE ✦</span></footer>
    </main>
  )
}
export default App
