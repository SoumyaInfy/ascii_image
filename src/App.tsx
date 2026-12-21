import { useEffect, useRef, useState } from 'react'
import './App.css'

type Point = { x: number; y: number; px: number; py: number; hx: number; hy: number; size: number; phase: number; light: number }
type Scene = 'idle' | 'forming' | 'portrait' | 'heart' | 'proposal'

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const pointsRef = useRef<Point[]>([])
  const sceneRef = useRef<Scene>('idle')
  const frameRef = useRef(0)
  const rafRef = useRef(0)
  const startRef = useRef(0)
  const [photoName, setPhotoName] = useState('')
  const [ready, setReady] = useState(false)
  const [scene, setScene] = useState<Scene>('idle')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Choose a photograph to begin the show.')
  const [videoUrl, setVideoUrl] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const changeScene = (next: Scene) => {
    sceneRef.current = next
    setScene(next)
    frameRef.current = 0
    startRef.current = performance.now()
  }

  const buildPortrait = (image: HTMLImageElement) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = 1280
    canvas.height = 720

    const sample = document.createElement('canvas')
    // A portrait upload is framed around its upper portion so the face is
    // prominent. Landscape photos retain their full composition.
    const portrait = image.naturalHeight > image.naturalWidth * 1.08
    const sx = portrait ? image.naturalWidth * .08 : 0
    const sy = portrait ? image.naturalHeight * .015 : 0
    const sw = portrait ? image.naturalWidth * .84 : image.naturalWidth
    const sh = portrait ? image.naturalHeight * .68 : image.naturalHeight
    const ratio = sw / sh
    const boxW = 470, boxH = 500
    const drawW = ratio > boxW / boxH ? boxW : boxH * ratio
    const drawH = ratio > boxW / boxH ? boxW / ratio : boxH
    const columns = Math.max(90, Math.round(150 * drawW / boxW))
    const rows = Math.max(90, Math.round(164 * drawH / boxH))
    sample.width = columns
    sample.height = rows
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, columns, rows)
    const data = ctx.getImageData(0, 0, columns, rows).data
    const cellX = drawW / columns
    const cellY = drawH / rows
    const left = (1280 - drawW) / 2
    const top = 345 - drawH / 2
    const points: Point[] = []
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = (y * columns + x) * 4
        const lum = (data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722) / 255
        // Every drone is a neutral white light; source luminance controls intensity.
        const light = .42 + lum * .58
        const px = left + (x + .5) * cellX
        const py = top + (y + .5) * cellY
        const t = (points.length / (columns * rows)) * Math.PI * 2
        const hx = 16 * Math.pow(Math.sin(t), 3)
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)
        points.push({
          x: Math.random() * 1280,
          y: Math.random() * 720,
          px, py,
          hx: 640 + hx * 13.5,
          hy: 270 - hy * 13.5,
          size: 1.25 + light * 1.15,
          phase: Math.random() * Math.PI * 2,
          light,
        })
      }
    }
    pointsRef.current = points
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = 1280
    canvas.height = 720
    let alive = true
    const stars = Array.from({ length: 230 }, () => ({
      x: Math.random() * 1280, y: Math.random() * 720,
      r: Math.random() * 1.25 + .25, a: Math.random() * .55 + .15,
      phase: Math.random() * Math.PI * 2,
    }))
    const fireworks = (time: number) => {
      const cycle = time % 520
      if (cycle > 390) return
      const burst = Math.floor(time / 520)
      const cx = 120 + ((burst * 293) % 1040)
      const cy = 95 + ((burst * 79) % 190)
      const progress = cycle / 390
      for (let i = 0; i < 34; i++) {
        const angle = (i / 34) * Math.PI * 2
        const radius = progress * (22 + (i % 5) * 4)
        const alpha = (1 - progress) * .8
        ctx.fillStyle = `rgba(245,248,255,${alpha})`
        ctx.beginPath()
        ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 1.1, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const drawProposal = (time: number) => {
      // Minimal white drone-light silhouette: a kneeling figure facing a standing figure.
      const fade = Math.min(1, time / 900)
      ctx.save()
      ctx.globalAlpha = fade
      ctx.shadowColor = '#f7fbff'
      ctx.shadowBlur = 12
      ctx.fillStyle = '#f7fbff'
      const dot = (x: number, y: number, r = 3) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
      // Standing person on the right
      dot(760, 455, 5)
      for (let y = 468; y < 545; y += 9) dot(760, y, 2.5)
      for (let y = 545; y < 620; y += 8) { dot(748 - (y - 545) * .12, y, 2.4); dot(773 + (y - 545) * .12, y, 2.4) }
      // Kneeling person on the left, leaning forward
      dot(650, 505, 5)
      for (let y = 517; y < 570; y += 8) dot(650 + (y - 517) * .25, y, 2.5)
      for (let x = 652; x < 720; x += 8) dot(x, 570 + (x - 652) * .18, 2.4)
      for (let x = 650; x < 708; x += 8) dot(x, 610, 2.4)
      // Raised hand and tiny ring sparkle
      for (let i = 0; i < 5; i++) dot(720 + i * 5, 526 - i * 3, 2)
      dot(748, 510, 3.2)
      ctx.restore()
    }
    const draw = () => {
      if (!alive) return
      const now = performance.now()
      const current = sceneRef.current
      const elapsed = now - startRef.current
      const frame = frameRef.current++
      ctx.fillStyle = '#030711'
      ctx.fillRect(0, 0, 1280, 720)
      // Layered night-sky atmosphere and distant horizon haze.
      const sky = ctx.createLinearGradient(0, 0, 0, 720)
      sky.addColorStop(0, '#050b19')
      sky.addColorStop(.62, '#081426')
      sky.addColorStop(1, '#101b2c')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 1280, 720)
      const haze = ctx.createRadialGradient(640, 430, 30, 640, 430, 590)
      haze.addColorStop(0, '#253b5428')
      haze.addColorStop(1, '#05091400')
      ctx.fillStyle = haze
      ctx.fillRect(0, 0, 1280, 720)
      stars.forEach(s => {
        const twinkle = s.a * (.72 + Math.sin(now / 900 + s.phase) * .28)
        ctx.fillStyle = `rgba(231,240,255,${twinkle})`
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill()
      })
      fireworks(now / 10)
      const points = pointsRef.current
      const toHeart = current === 'heart' || current === 'proposal'
      points.forEach((p, i) => {
        const targetX = toHeart ? p.hx : p.px
        const targetY = toHeart ? p.hy : p.py
        const progress = current === 'forming' ? Math.min(1, elapsed / 2600) : 1
        const xTarget = current === 'forming' ? p.x + (targetX - p.x) * progress : targetX
        const yTarget = current === 'forming' ? p.y + (targetY - p.y) * progress : targetY
        p.x += (xTarget - p.x) * (current === 'forming' ? .12 : .18)
        p.y += (yTarget - p.y) * (current === 'forming' ? .12 : .18)
        const shimmer = .78 + .22 * (1 + Math.sin(now / 260 + p.phase)) / 2
        const brightness = p.light * shimmer
        ctx.beginPath()
        ctx.fillStyle = `rgba(245,249,255,${brightness})`
        ctx.shadowColor = '#f5f8ff'
        ctx.shadowBlur = current === 'forming' ? 5 : 8
        ctx.arc(p.x, p.y, p.size * (current === 'forming' ? 1 : 1.05), 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.shadowBlur = 0
      if (current === 'forming' && elapsed > 3300) {
        changeScene('portrait')
        setMessage('A portrait written in white light.')
      } else if (current === 'portrait' && elapsed > 4800) {
        changeScene('heart')
        setMessage('The lights gather into a heart…')
      } else if (current === 'heart' && elapsed > 3600) {
        changeScene('proposal')
        setMessage('A little moment beneath the stars.')
      } else if (current === 'proposal' && elapsed > 6500) {
        changeScene('portrait')
        setMessage('Your portrait shines again in the night.')
      }
      if (current === 'proposal') drawProposal(elapsed)
      rafRef.current = requestAnimationFrame(draw)
    }
    rafRef.current = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(rafRef.current) }
  }, [])

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])

  const upload = (file?: File) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setMessage('Please choose a JPG, PNG or WebP image.'); return }
    if (file.size > 12 * 1024 * 1024) { setMessage('Choose an image under 12 MB.'); return }
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      buildPortrait(image)
      setPhotoName(file.name)
      setReady(true)
      setVideoUrl('')
      setShowPreview(false)
      changeScene('forming')
      setMessage('The drones are taking their places…')
      URL.revokeObjectURL(url)
    }
    image.onerror = () => { URL.revokeObjectURL(url); setMessage('Could not read that image. Try another one.') }
    image.src = url
    if (fileRef.current) fileRef.current.value = ''
  }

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
      setVideoUrl(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })))
      setShowPreview(true); setBusy(false)
      stream.getTracks().forEach(track => track.stop())
      setMessage('Your private video is ready to preview or save.')
    }
    recorder.start()
    window.setTimeout(() => recorder.stop(), 17000)
    setMessage('Recording the full light-show sequence…')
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
        <p className="subhead">A photograph. A sky full of lights. A little story in the stars.</p>
      </section>
      <section className="sky-workspace">
        <div className="stage-wrap">
          <div className="stage-top"><span><i/> NIGHT SKY · LIVE</span><span>{ready ? 'LIGHT SHOW IN PROGRESS' : 'WAITING FOR A PHOTOGRAPH'}</span></div>
          <canvas ref={canvasRef} className="sky-canvas" />
          <div className="stage-caption">{scene === 'heart' ? 'A HEART, FORMED IN THE NIGHT SKY' : scene === 'proposal' ? 'A MOMENT UNDER THE STARS' : scene === 'forming' ? 'THE DRONES ARE FORMING HER PORTRAIT' : ready ? 'HER PORTRAIT, MADE OF WHITE LIGHT' : 'A SKY FULL OF POSSIBILITY'}</div>
        </div>
        <aside className="sky-controls">
          <div className="control-kicker">01 / YOUR PHOTOGRAPH</div>
          <button className="upload-card" onClick={() => fileRef.current?.click()}>
            <span className="upload-plus">{ready ? '↻' : '＋'}</span>
            <strong>{photoName || 'Choose a photograph'}</strong>
            <small>JPG · PNG · WEBP · UP TO 12 MB</small>
          </button>
          <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={event => upload(event.target.files?.[0])}/>
          <p className="privacy-note">Processed on this device only. Upload another photograph whenever you like.</p>
          <div className="control-kicker second">02 / THE LIGHT SHOW</div>
          <p className="show-description">White drone lights form the portrait, then flow into a heart and a small proposal beneath the stars.</p>
          <button className="secondary-button record-button" onClick={recordVideo} disabled={!ready || busy}>◉ {busy ? 'RECORDING…' : 'RECORD THE SHOW'}</button>
          {showPreview && videoUrl && <div className="video-card"><div className="video-title">YOUR SHOW · VIDEO PREVIEW</div><video src={videoUrl} controls playsInline/><button className="download-button" onClick={download}>↓ DOWNLOAD VIDEO</button></div>}
          <p className="status">{message}</p>
        </aside>
      </section>
      <footer className="sky-footer"><span>SKYSHOW — PERSONAL LIGHT ART</span><span>MADE ENTIRELY ON YOUR DEVICE ✦</span></footer>
    </main>
  )
}
export default App
