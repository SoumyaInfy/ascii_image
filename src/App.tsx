import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import './App.css'

type Drone = { x: number; y: number; portraitX: number; portraitY: number; heartX: number; heartY: number; size: number; phase: number; brightness: number }
type Dot = { x: number; y: number }
type Scene = 'idle' | 'forming' | 'portrait' | 'heart' | 'proposal'

const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const VISION_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'

function pointInPolygon(x: number, y: number, polygon: Array<{ x: number; y: number }>) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j]
    const intersects = ((a.y > y) !== (b.y > y)) && (x < ((b.x - a.x) * (y - a.y)) / ((b.y - a.y) || 1e-8) + a.x)
    if (intersects) inside = !inside
  }
  return inside
}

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
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null)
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

  const getFaceLandmarker = async () => {
    if (faceLandmarkerRef.current) return faceLandmarkerRef.current
    const vision = await FilesetResolver.forVisionTasks(VISION_WASM)
    const landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 5,
    })
    faceLandmarkerRef.current = landmarker
    return landmarker
  }

  const buildPortrait = (image: HTMLImageElement, landmarker: FaceLandmarker) => {
    const canvas = canvasRef.current
    if (!canvas) return false
    const detectedFaces = landmarker.detect(image).faceLandmarks ?? []
    // If a group photo is uploaded, choose the largest visible face rather
    // than relying on detector ordering or any test-photo-specific coordinates.
    const face = detectedFaces
      .map(landmarks => {
        const xs = landmarks.map(p => p.x)
        const ys = landmarks.map(p => p.y)
        return { landmarks, area: (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) }
      })
      .sort((a, b) => b.area - a.area)[0]?.landmarks
    if (!face?.length) return false

    // Face oval landmarks, ordered around the jaw, temples and forehead.
    const ovalIds = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
    const raw = ovalIds.map(index => face[index]).filter(Boolean).map(p => ({ x: p.x, y: p.y }))
    if (raw.length < 30) return false
    const center = raw.reduce((acc, p) => ({ x: acc.x + p.x / raw.length, y: acc.y + p.y / raw.length }), { x: 0, y: 0 })
    // Expand above the forehead to retain the hairstyle, and slightly around
    // the jaw. The phone/hand outside the face mesh is intentionally excluded.
    const polygon = raw.map(p => ({
      x: Math.max(0, Math.min(1, center.x + (p.x - center.x) * 1.17)),
      y: Math.max(0, Math.min(1, center.y + (p.y - center.y) * (p.y < center.y ? 1.30 : 1.12) - (p.y < center.y ? .025 : 0))),
    }))
    const minX = Math.max(0, Math.min(...polygon.map(p => p.x)))
    const maxX = Math.min(1, Math.max(...polygon.map(p => p.x)))
    const minY = Math.max(0, Math.min(...polygon.map(p => p.y)))
    const maxY = Math.min(1, Math.max(...polygon.map(p => p.y)))
    const cropW = (maxX - minX) * image.naturalWidth
    const cropH = (maxY - minY) * image.naturalHeight
    if (cropW < 40 || cropH < 40) return false

    canvas.width = W
    canvas.height = H
    const sample = document.createElement('canvas')
    const boxW = 430, boxH = 500
    const aspect = cropW / cropH
    const drawW = aspect > boxW / boxH ? boxW : boxH * aspect
    const drawH = aspect > boxW / boxH ? boxW / aspect : boxH
    const cols = Math.max(100, Math.round(drawW / 3.4))
    const rows = Math.max(110, Math.round(drawH / 3.4))
    sample.width = cols
    sample.height = rows
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(image, minX * image.naturalWidth, minY * image.naturalHeight, cropW, cropH, 0, 0, cols, rows)
    const pixels = ctx.getImageData(0, 0, cols, rows).data
    const left = (W - drawW) / 2
    const top = 315 - drawH / 2
    const cellW = drawW / cols
    const cellH = drawH / rows
    const drones: Drone[] = []
    const gray = new Float32Array(cols * rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4
        gray[y * cols + x] = (pixels[i] * .2126 + pixels[i + 1] * .7152 + pixels[i + 2] * .0722) / 255
      }
    }
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const imageX = minX + (x / cols) * (maxX - minX)
        const imageY = minY + (y / rows) * (maxY - minY)
        if (!pointInPolygon(imageX, imageY, polygon)) continue
        const at = (xx: number, yy: number) => gray[yy * cols + xx]
        const gx = Math.abs(at(x + 1, y) - at(x - 1, y))
        const gy = Math.abs(at(x, y + 1) - at(x, y - 1))
        const contrast = Math.abs(at(x, y) - (at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2)) / 4)
        const detail = Math.hypot(gx, gy)
        // Sparse interior scaffold plus denser points on facial features and edges.
        const scaffold = (x % 4 === 0 && y % 4 === 0)
        if (!scaffold && detail < .055 && contrast < .075) continue
        if (scaffold && ((x * 19 + y * 23) % 5 === 0)) continue
        const brightness = .70 + Math.min(.28, detail * 1.8 + contrast)
        const px = left + (x + .5) * cellW
        const py = top + (y + .5) * cellH
        const t = Math.random() * Math.PI * 2
        const hx = 16 * Math.pow(Math.sin(t), 3)
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)
        drones.push({
          x: Math.random() * W, y: Math.random() * H,
          portraitX: px, portraitY: py,
          heartX: 640 + hx * 13, heartY: 280 - hy * 13,
          size: 1.15 + Math.random() * .35,
          phase: Math.random() * Math.PI * 2,
          brightness,
        })
      }
    }
    if (drones.length < 350) return false
    dronesRef.current = drones
    heartRef.current = lineDots(Array.from({ length: 121 }, (_, i) => {
      const t = (i / 120) * Math.PI * 2
      return [640 + 185 * Math.pow(Math.sin(t), 3), 280 - 13 * 13 * Math.cos(t) + 5 * 13 * Math.cos(2*t) + 2 * 13 * Math.cos(3*t) + 13 * Math.cos(4*t)] as [number, number]
    }), 8)
    const proposalLines: [number, number][][] = [
      [[555, 455], [548, 470], [548, 495], [560, 515], [582, 525], [610, 525]],
      [[548, 495], [525, 515], [510, 545], [535, 558], [575, 558]],
      [[560, 515], [580, 542], [615, 548], [642, 548]],
      [[570, 482], [595, 468], [620, 475], [638, 492]],
      [[638, 492], [652, 477]],
      [[735, 445], [735, 470], [735, 500], [735, 535], [735, 570]],
      [[735, 570], [715, 600], [710, 635]],
      [[735, 570], [755, 600], [762, 635]],
      [[735, 495], [710, 520], [690, 540]],
    ]
    proposalRef.current = proposalLines.flatMap(points => lineDots(points, 8))
    return true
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
    image.onload = async () => {
      try {
        setMessage('Finding the face and mapping its features…')
        const landmarker = await getFaceLandmarker()
        const built = buildPortrait(image, landmarker)
        if (!built) {
          setMessage('I could not find a clear face in this photograph. Try a front-facing or slightly turned portrait with the face unobstructed.')
          URL.revokeObjectURL(url)
          return
        }
        setPhotoName(file.name)
        setReady(true)
        setVideoUrl('')
        setShowPreview(false)
        changeScene('forming')
        setMessage('Face landmarks found. Individual drones are taking their positions…')
      } catch (error) {
        console.error('Face landmark setup failed:', error)
        setMessage('Face detection could not start. Check your internet connection and try again.')
      } finally {
        URL.revokeObjectURL(url)
      }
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
