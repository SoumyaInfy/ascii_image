import { useEffect, useRef, useState } from 'react'
import './App.css'

type Drone = { x: number; y: number; portraitX: number; portraitY: number; heartX: number; heartY: number; size: number; phase: number; brightness: number }
type Dot = { x: number; y: number }
type Scene = 'idle' | 'forming' | 'portrait' | 'heart' | 'proposal'

const W = 1280
const H = 720

function lineDots(points: [number, number][], spacing = 8): Dot[] {
  const result: Dot[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1]
    const distance = Math.hypot(x2 - x1, y2 - y1)
    const steps = Math.max(1, Math.ceil(distance / spacing))
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      result.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t })
    }
  }
  const last = points[points.length - 1]
  result.push({ x: last[0], y: last[1] })
  return result
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dronesRef = useRef<Drone[]>([])
  const heartRef = useRef<Dot[]>([])
  const proposalRef = useRef<Dot[]>([])
  const sceneRef = useRef<Scene>('idle')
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
    startRef.current = performance.now()
  }

  const buildPortrait = (image: HTMLImageElement) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = W
    canvas.height = H
    const sample = document.createElement('canvas')
    const portrait = image.naturalHeight > image.naturalWidth * 1.08
    const sx = portrait ? image.naturalWidth * .06 : 0
    const sy = portrait ? image.naturalHeight * .025 : 0
    const sw = portrait ? image.naturalWidth * .88 : image.naturalWidth
    const sh = portrait ? image.naturalHeight * .72 : image.naturalHeight
    const aspect = sw / sh
    const boxW = 340
    const boxH = 420
    const drawW = aspect > boxW / boxH ? boxW : boxH * aspect
    const drawH = aspect > boxW / boxH ? boxW / aspect : boxH
    // A sparse sampling grid gives each drone its own dark space.
    const cols = Math.max(38, Math.round(drawW / 7))
    const rows = Math.max(44, Math.round(drawH / 7))
    sample.width = cols
    sample.height = rows
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, cols, rows)
    const pixels = ctx.getImageData(0, 0, cols, rows).data
    const cellW = drawW / cols
    const cellH = drawH / rows
    const left = (W - drawW) / 2
    const top = 322 - drawH / 2
    const luminanceMap = new Float32Array(cols * rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4
        luminanceMap[y * cols + x] = (pixels[i] * .2126 + pixels[i + 1] * .7152 + pixels[i + 2] * .0722) / 255
      }
    }
    const drones: Drone[] = []
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const nx = (x / (cols - 1) - .5) / .49
        const ny = (y / (rows - 1) - .5) / .49
        // A soft oval head boundary removes the rectangular photo frame.
        const oval = nx * nx + ny * ny
        if (oval > 1.04) continue
        const at = (xx: number, yy: number) => luminanceMap[yy * cols + xx]
        const gx = Math.abs(at(x + 1, y) - at(x - 1, y)) + Math.abs(at(x + 2, y) - at(x - 2, y)) * .5
        const gy = Math.abs(at(x, y + 1) - at(x, y - 1)) + Math.abs(at(x, y + 2) - at(x, y - 2)) * .5
        const gradient = Math.hypot(gx, gy)
        const lum = at(x, y)
        const localMean = (at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2)) / 4
        const featureContrast = Math.abs(lum - localMean)
        // Place lights on visible contours and high-contrast facial features,
        // not at every pixel in the rectangular source crop.
        const edge = gradient > .115
        const feature = featureContrast > .105 && (lum < .42 || lum > .78)
        const hairline = oval < .9 && gradient > .075 && lum < .58
        if (!edge && !feature && !hairline) continue
        // Stable thinning keeps real gaps between individual drone lights.
        if ((x * 13 + y * 29) % 7 === 0) continue
        const px = left + (x + .5 + (Math.random() - .5) * .22) * cellW
        const py = top + (y + .5 + (Math.random() - .5) * .22) * cellH
        const t = Math.random() * Math.PI * 2
        const hx = 16 * Math.pow(Math.sin(t), 3)
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)
        drones.push({
          x: Math.random() * W, y: Math.random() * H,
          portraitX: px, portraitY: py,
          heartX: 640 + hx * 13, heartY: 280 - hy * 13,
          size: 1.15 + Math.random() * .45,
          phase: Math.random() * Math.PI * 2,
          brightness: .72 + Math.min(.25, gradient + featureContrast),
        })
      }
    }
    dronesRef.current = drones
    heartRef.current = lineDots(Array.from({ length: 121 }, (_, i) => {
      const t = (i / 120) * Math.PI * 2
      return [640 + 185 * 16 * Math.pow(Math.sin(t), 3) / 16, 280 - 185 * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) / 16] as [number, number]
    }), 8)
    // A deliberately composed, readable proposal silhouette made from separate
    // drone formations: kneeling person at left, standing person at right, ring above.
    const proposalLines: [number, number][][] = [
      [[555, 455], [548, 470], [548, 495], [560, 515], [582, 525], [610, 525]], // kneeling head/body
      [[548, 495], [525, 515], [510, 545], [535, 558], [575, 558]], // bent leg
      [[560, 515], [580, 542], [615, 548], [642, 548]], // forward leg
      [[570, 482], [595, 468], [620, 475], [638, 492]], // raised arm
      [[638, 492], [652, 477]], // ring hand
      [[735, 445], [735, 470], [735, 500], [735, 535], [735, 570]], // standing body
      [[735, 570], [715, 600], [710, 635]], // left leg
      [[735, 570], [755, 600], [762, 635]], // right leg
      [[735, 495], [710, 520], [690, 540]], // arm reaching toward proposer
    ]
    proposalRef.current = proposalLines.flatMap(points => lineDots(points, 8))
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = W
    canvas.height = H
    let alive = true
    let animationFrameId = 0
    const stars = Array.from({ length: 190 }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * .85 + .25, alpha: Math.random() * .42 + .12,
      phase: Math.random() * Math.PI * 2,
    }))
    const drawLights = (dots: Dot[], time: number, radius = 1.7) => {
      dots.forEach((p, i) => {
        const twinkle = .78 + .22 * (1 + Math.sin(time / 300 + i * .7)) / 2
        ctx.beginPath()
        ctx.fillStyle = `rgba(250,252,255,${twinkle})`
        ctx.shadowColor = '#f8fbff'
        ctx.shadowBlur = 7
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.shadowBlur = 0
    }
    const fireworks = (time: number) => {
      const cycle = time % 7200
      if (cycle > 850) return
      const burst = Math.floor(time / 7200)
      const cx = 140 + (burst * 317) % 1000
      const cy = 105 + (burst * 83) % 180
      const progress = cycle / 850
      for (let i = 0; i < 42; i++) {
        const a = i * Math.PI * 2 / 42
        const r = progress * (12 + (i % 4) * 5)
        ctx.beginPath()
        ctx.fillStyle = `rgba(255,255,255,${(1 - progress) * .8})`
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const draw = () => {
      if (!alive) return
      const now = performance.now()
      const current = sceneRef.current
      const elapsed = now - startRef.current
      ctx.fillStyle = '#02050c'
      ctx.fillRect(0, 0, W, H)
      const sky = ctx.createLinearGradient(0, 0, 0, H)
      sky.addColorStop(0, '#02050c')
      sky.addColorStop(.7, '#050b17')
      sky.addColorStop(1, '#080f1c')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, W, H)
      stars.forEach(s => {
        ctx.fillStyle = `rgba(226,237,255,${s.alpha * (.7 + .3 * Math.sin(now / 950 + s.phase))})`
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill()
      })
      fireworks(now)
      const drones = dronesRef.current
      if (current === 'forming' || current === 'portrait') {
        drones.forEach(d => {
          const tx = d.portraitX, ty = d.portraitY
          d.x += (tx - d.x) * (current === 'forming' ? .075 : .22)
          d.y += (ty - d.y) * (current === 'forming' ? .075 : .22)
          const shimmer = .86 + .14 * Math.sin(now / 260 + d.phase)
          ctx.beginPath()
          ctx.fillStyle = `rgba(250,252,255,${d.brightness * shimmer})`
          ctx.shadowColor = '#ffffff'
          ctx.shadowBlur = 5
          ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2)
          ctx.fill()
        })
        ctx.shadowBlur = 0
      } else if (current === 'heart') {
        const dots = heartRef.current
        drawLights(dots, now, 2)
      } else if (current === 'proposal') {
        drawLights(heartRef.current, now, 2)
        drawLights(proposalRef.current, now, 1.9)
        // The ring gets its own bright halo so the action reads immediately.
        const ringPulse = 1 + .2 * Math.sin(now / 170)
        ctx.beginPath()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2
        ctx.shadowColor = '#ffffff'
        ctx.shadowBlur = 12
        ctx.arc(655, 477, 5 * ringPulse, 0, Math.PI * 2)
        ctx.stroke()
        ctx.shadowBlur = 0
      }
      if (current === 'forming' && elapsed > 5200) {
        changeScene('portrait')
        setMessage('A face in the sky, formed by individual white drones.')
      } else if (current === 'portrait' && elapsed > 6200) {
        changeScene('heart')
        setMessage('The portrait is dissolving into a heart.')
      } else if (current === 'heart' && elapsed > 3600) {
        changeScene('proposal')
        setMessage('A proposal beneath the heart.')
      } else if (current === 'proposal' && elapsed > 6000) {
        changeScene('portrait')
        setMessage('The portrait returns to the night sky.')
      }
      animationFrameId = requestAnimationFrame(draw)
    }
    animationFrameId = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(animationFrameId) }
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
      setMessage('Individual drones are taking their positions…')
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
      setMessage('Your video is ready to preview or save.')
    }
    recorder.start()
    window.setTimeout(() => recorder.stop(), 21000)
    setMessage('Recording the complete drone-show sequence…')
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
          <div className="stage-top"><span><i/> NIGHT SKY · LIVE</span><span>{ready ? 'DRONE FORMATION' : 'WAITING FOR A PHOTOGRAPH'}</span></div>
          <canvas ref={canvasRef} className="sky-canvas" />
          <div className="stage-caption">{scene === 'heart' ? 'A HEART IN THE NIGHT SKY' : scene === 'proposal' ? 'A PROPOSAL BENEATH THE STARS' : scene === 'forming' ? 'INDIVIDUAL DRONES FIND THEIR PLACES' : ready ? 'HER FACE, FORMED BY WHITE DRONE LIGHTS' : 'A SKY FULL OF POSSIBILITY'}</div>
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
          <p className="show-description">A sparse formation of individual white drones creates the portrait, then reshapes into a heart and a proposal scene.</p>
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
