import { useEffect, useRef, useState } from 'react'
import './App.css'

type Point = { x: number; y: number; tx: number; ty: number; size: number; phase: number; color: string }
type Mode = 'idle' | 'forming' | 'portrait' | 'heart' | 'finale'

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const pointsRef = useRef<Point[]>([])
  const imageRef = useRef<HTMLImageElement | null>(null)
  const frameRef = useRef(0)
  const rafRef = useRef(0)
  const modeRef = useRef<Mode>('idle')
  const [photoName, setPhotoName] = useState('')
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('idle')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Your photograph stays on this device.')
  const [videoUrl, setVideoUrl] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const setScene = (next: Mode) => { modeRef.current = next; setMode(next); frameRef.current = 0 }
  const buildPortrait = (image: HTMLImageElement) => {
    const sample = document.createElement('canvas')
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const w = 190, h = 132
    sample.width = w; sample.height = h
    const scale = Math.max(w / image.width, h / image.height)
    const sw = w / scale, sh = h / scale
    ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    const points: Point[] = []
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4
      const lum = (data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722) / 255
      if (lum > .88 && (x + y) % 2) continue
      const brightness = Math.max(.22, Math.min(1, 1 - lum * .72))
      const color = lum < .32 ? '#f4d8a2' : lum < .62 ? '#e6c58e' : '#b9d5e0'
      points.push({ x: Math.random() * 1280, y: Math.random() * 720, tx: 0, ty: 0, size: .7 + brightness * 1.15, phase: Math.random() * Math.PI * 2, color })
    }
    const selected = points.filter((_, i) => i % 2 === 0)
    selected.forEach((point, index) => {
      const pixel = index * 2
      const x = pixel % w, y = Math.floor(pixel / w)
      point.tx = 640 + (x - w / 2) * 4.1
      point.ty = 340 + (y - h / 2) * 4.1
    })
    pointsRef.current = selected
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = 1280; canvas.height = 720
    let alive = true
    const draw = () => {
      if (!alive) return
      const w = canvas.width, h = canvas.height, frame = frameRef.current++
      const current = modeRef.current
      ctx.fillStyle = 'rgba(5, 9, 20, 0.32)'
      ctx.fillRect(0, 0, w, h)
      const glow = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 520)
      glow.addColorStop(0, current === 'heart' || current === 'finale' ? '#50253b22' : '#243c5820')
      glow.addColorStop(1, '#05091400')
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 95; i++) {
        const x = (i * 197 + 31) % w, y = (i * 113 + 17) % h
        ctx.fillStyle = 'rgba(225,232,245,.36)'
        ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1)
      }
      const points = pointsRef.current
      points.forEach((p, i) => {
        let tx = p.tx, ty = p.ty
        if (current === 'heart' || current === 'finale') {
          const t = (i / points.length) * Math.PI * 2
          const hx = 16 * Math.pow(Math.sin(t), 3)
          const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)
          tx = 640 + hx * 13
          ty = 350 - hy * 13
        }
        if (current === 'idle') { tx = (i * 83) % w; ty = (i * 47) % h }
        if (current === 'forming') {
          const progress = Math.min(1, frame / 150)
          tx = p.x + (p.tx - p.x) * progress
          ty = p.y + (p.ty - p.y) * progress
        }
        const drift = current === 'portrait' ? Math.sin(frame / 32 + p.phase) * 1.4 : 0
        const pulse = current === 'heart' || current === 'finale' ? 1 + Math.sin(frame / 12) * .12 : 1
        const x = current === 'forming' ? tx : p.x + (tx - p.x) * .085
        const y = current === 'forming' ? ty : p.y + (ty - p.y) * .085
        p.x = x; p.y = y
        ctx.beginPath()
        ctx.fillStyle = p.color
        ctx.shadowColor = p.color
        ctx.shadowBlur = current === 'finale' ? 16 : 8
        ctx.arc(x, y + drift, p.size * pulse, 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.shadowBlur = 0
      if (current === 'finale') {
        for (let i = 0; i < 42; i++) {
          const angle = i * 2.399
          const radius = (frame * 2.4 + i * 13) % 260
          const x = 640 + Math.cos(angle) * radius
          const y = 350 + Math.sin(angle) * radius
          ctx.fillStyle = `rgba(255, ${180 + i % 60}, 130, ${Math.max(0, 1 - radius / 270)})`
          ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill()
        }
      }
      rafRef.current = requestAnimationFrame(draw)
    }
    ctx.fillStyle = '#050914'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    rafRef.current = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(rafRef.current) }
  }, [])

  useEffect(() => { return () => { if (videoUrl) URL.revokeObjectURL(videoUrl) } }, [videoUrl])

  const upload = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setMessage('Please choose an image file.'); return }
    if (file.size > 12 * 1024 * 1024) { setMessage('Choose an image under 12 MB.'); return }
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      imageRef.current = image
      buildPortrait(image)
      setPhotoName(file.name)
      setReady(true)
      setVideoUrl('')
      setShowPreview(false)
      setScene('portrait')
      setMessage('Portrait mapped into individual light points.')
      URL.revokeObjectURL(url)
    }
    image.onerror = () => { URL.revokeObjectURL(url); setMessage('Could not read that image. Try another one.') }
    image.src = url
  }

  const startShow = () => {
    if (!ready) { fileRef.current?.click(); return }
    pointsRef.current.forEach(point => { point.x = Math.random() * 1280; point.y = Math.random() * 720 })
    setScene('forming')
    setMessage('The lights are finding their places…')
    window.setTimeout(() => { setScene('portrait'); setMessage('Your portrait is shining in the night.') }, 6500)
  }
  const finale = () => { setScene('heart'); setMessage('A little constellation, just for this moment.') }
  const recordVideo = () => {
    const canvas = canvasRef.current
    if (!canvas || !('MediaRecorder' in window)) { setMessage('Video recording is not supported in this browser.'); return }
    const stream = canvas.captureStream(30)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: BlobPart[] = []
    setBusy(true); setVideoUrl(''); setShowPreview(false)
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' })
      setVideoUrl(URL.createObjectURL(blob)); setShowPreview(true); setBusy(false)
      stream.getTracks().forEach(track => track.stop())
      setMessage('Your private video is ready to preview.')
    }
    recorder.start()
    // Record a complete sequence: lights gather, portrait settles, then becomes a heart.
    pointsRef.current.forEach(point => { point.x = Math.random() * 1280; point.y = Math.random() * 720 })
    setScene('forming')
    const started = performance.now()
    const sequence = () => {
      const elapsed = performance.now() - started
      if (elapsed > 5200 && modeRef.current !== 'portrait') setScene('portrait')
      if (elapsed > 7600 && modeRef.current !== 'heart') setScene('heart')
      if (elapsed < 11500) requestAnimationFrame(sequence)
      else recorder.stop()
    }
    sequence()
  }
  const download = () => {
    if (!videoUrl) return
    const link = document.createElement('a'); link.href = videoUrl; link.download = 'skyshow.webm'; link.click()
  }

  return (
    <main className="sky-app">
      <header className="sky-header"><a className="sky-logo" href="#">SKYSHOW<span> / A LIGHT SHOW FOR YOU</span></a><span className="privacy"><i /> PHOTO STAYS ON THIS DEVICE</span></header>
      <section className="sky-hero">
        <p className="eyebrow">A LITTLE MAGIC, MADE OF LIGHT</p>
        <h1>Make the night<br/><em>look up.</em></h1>
        <p className="subhead">Turn a photograph into a sky full of light.<br/>A tiny drone show, made just for the joy of seeing it.</p>
      </section>
      <section className="sky-workspace">
        <div className="stage-wrap">
          <div className="stage-top"><span><i/> LIVE SKY</span><span>{ready ? 'PORTRAIT READY' : 'WAITING FOR A PORTRAIT'}</span></div>
          <canvas ref={canvasRef} className="sky-canvas" />
          <div className="stage-caption">{mode === 'heart' || mode === 'finale' ? 'A HEART, MADE OF LIGHT' : mode === 'portrait' || mode === 'forming' ? 'YOUR PORTRAIT IN THE SKY' : 'A SKY FULL OF POSSIBILITY'}</div>
        </div>
        <aside className="sky-controls">
          <div className="control-kicker">01 / YOUR PORTRAIT</div>
          <button className="upload-card" onClick={() => fileRef.current?.click()}>
            <span className="upload-plus">＋</span><strong>{photoName || 'Choose a photograph'}</strong><small>JPG · PNG · WEBP · UP TO 12 MB</small>
          </button>
          <input ref={fileRef} hidden type="file" accept="image/*" onChange={event => upload(event.target.files?.[0])}/>
          <p className="privacy-note">Your image is processed locally. It is never sent to a server.</p>
          <div className="control-kicker second">02 / THE SHOW</div>
          <button className="action-button" onClick={startShow} disabled={busy}>✦ {ready ? 'START THE DRONE SHOW' : 'UPLOAD TO BEGIN'}</button>
          <button className="secondary-button" onClick={finale} disabled={!ready || busy}>♡ REVEAL THE HEART</button>
          <button className="secondary-button" onClick={recordVideo} disabled={!ready || busy}>◉ {busy ? 'RECORDING…' : 'RECORD THE SHOW'}</button>
          {showPreview && videoUrl && <div className="video-card"><div className="video-title">YOUR SHOW · VIDEO PREVIEW</div><video src={videoUrl} controls playsInline/><button className="download-button" onClick={download}>↓ DOWNLOAD VIDEO</button></div>}
          <p className="status">{message}</p>
        </aside>
      </section>
      <footer className="sky-footer"><span>SKYSHOW — PERSONAL LIGHT ART</span><span>MADE ENTIRELY ON YOUR DEVICE ✦</span></footer>
    </main>
  )
}
export default App
