import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const RAMP = '  ..,:;irsXA253hMHGS#9B&@'
type RenderSettings = { columns: number; contrast: number; brightness: number; invert: boolean; zoom: number; focusX: number; focusY: number }
type StoryPreset = 'portrait' | 'propose' | 'hug' | 'heartbreak' | 'cry' | 'celebrate'
type Character = { url: string; name: string }
type VideoResult = { url: string; name: string }

const STORIES: { id: StoryPreset; label: string; symbol: string; description: string }[] = [
  { id: 'portrait', label: 'Solo portrait', symbol: '◉', description: 'A cinematic ASCII portrait' },
  { id: 'propose', label: 'The proposal', symbol: '♡', description: 'A little moment, a big question' },
  { id: 'hug', label: 'A warm hug', symbol: '↔', description: 'Two portraits drawn closer' },
  { id: 'heartbreak', label: 'Heartbreak', symbol: '⋆', description: 'A little space between two hearts' },
  { id: 'cry', label: 'A few tears', symbol: '⋱', description: 'A quiet, rainy moment' },
  { id: 'celebrate', label: 'Celebrate', symbol: '✳', description: 'A little joy, everywhere' },
]

function imageToAscii(url: string, opts: RenderSettings): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const width = opts.columns
      // Compensate for the tall shape of monospace glyph cells.
      const height = Math.max(1, Math.round(width * image.height / image.width * 0.48))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) { reject(new Error('Canvas is unavailable')); return }
      // Crop to a portrait detail window before sampling. The user can adjust zoom and vertical focus.
      const sourceAspect = image.width / image.height
      const targetAspect = width / height
      let cropWidth = image.width
      let cropHeight = image.height
      if (sourceAspect > targetAspect) cropWidth = image.height * targetAspect
      else cropHeight = image.width / targetAspect
      cropWidth /= opts.zoom
      cropHeight /= opts.zoom
      const sourceX = (image.width - cropWidth) * (opts.focusX / 100)
      const sourceY = (image.height - cropHeight) * (opts.focusY / 100)
      ctx.drawImage(image, sourceX, sourceY, cropWidth, cropHeight, 0, 0, width, height)
      const pixels = ctx.getImageData(0, 0, width, height).data
      const luminance = new Float32Array(width * height)
      const histogram = new Uint32Array(256)
      for (let p = 0; p < luminance.length; p++) {
        const i = p * 4
        const value = (pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722)
        luminance[p] = value
        histogram[Math.round(value)]++
      }
      // Stretch the tonal range so facial shadows, eyes and highlights survive ASCII quantisation.
      const percentile = (fraction: number) => {
        const target = luminance.length * fraction
        let total = 0
        for (let i = 0; i < histogram.length; i++) { total += histogram[i]; if (total >= target) return i }
        return 255
      }
      const black = percentile(0.035)
      const white = Math.max(black + 1, percentile(0.965))
      let output = ''
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const raw = luminance[y * width + x]
          let tone = Math.max(0, Math.min(1, (raw - black) / (white - black)))
          tone = Math.max(0, Math.min(1, (tone - 0.5) * opts.contrast + 0.5 + opts.brightness / 100))
          tone = Math.pow(tone, 0.82)
          if (opts.invert) tone = 1 - tone
          output += RAMP[Math.min(RAMP.length - 1, Math.floor(tone * (RAMP.length - 1)))]
        }
        output += '\n'
      }
      resolve(output)
    }
    image.onerror = () => reject(new Error('Could not read that image'))
    image.src = url
  })
}

function App() {
  const [characters, setCharacters] = useState<Character[]>([])
  const [ascii, setAscii] = useState<string[]>([])
  const [settings, setSettings] = useState<RenderSettings>({ columns: 176, contrast: 1.35, brightness: 0, invert: false, zoom: 1.15, focusX: 50, focusY: 46 })
  const [story, setStory] = useState<StoryPreset>('portrait')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Add one or two photos to begin')
  const [video, setVideo] = useState<VideoResult | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const charactersRef = useRef<Character[]>([])
  const inputRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)]

  useEffect(() => { charactersRef.current = characters }, [characters])
  useEffect(() => () => { charactersRef.current.forEach(character => URL.revokeObjectURL(character.url)) }, [])
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url) }, [video])

  useEffect(() => {
    let active = true
    if (!characters.length) { setAscii([]); return }
    setMessage('Refining facial details…')
    Promise.all(characters.map(character => imageToAscii(character.url, settings)))
      .then(results => { if (active) { setAscii(results); setMessage('Portraits rendered from your photos') } })
      .catch(() => { if (active) setMessage('Could not render that image. Try another file.') })
    return () => { active = false }
  }, [characters, settings])

  const handleFile = (file: File | undefined, index: number) => {
    if (!file) return
    if (index === 1 && !characters[0]) { setMessage('Add Character 01 before adding Character 02'); return }
    if (!file.type.startsWith('image/')) { setMessage('Please choose an image file'); return }
    if (file.size > 15 * 1024 * 1024) { setMessage('Image must be smaller than 15 MB'); return }
    setVideo(null)
    const url = URL.createObjectURL(file)
    if (characters[index]) URL.revokeObjectURL(characters[index].url)
    setCharacters(current => {
      const next = [...current]
      next[index] = { url, name: file.name }
      return next.slice(0, Math.max(current.length, index + 1))
    })
    if (index === 1) setStory('propose')
    setMessage('Rendering your photo…')
  }

  const drawStoryFrame = (ctx: CanvasRenderingContext2D, frame: number, portraits: string[], preset: StoryPreset) => {
    const { width, height } = ctx.canvas
    const t = frame / 144
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#111b16'); bg.addColorStop(0.55, '#080d0a'); bg.addColorStop(1, '#17120f')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = '#b7ff5a22'
    ctx.lineWidth = 1
    ctx.strokeRect(34, 34, width - 68, height - 68)
    ctx.fillStyle = '#b7ff5a'
    ctx.font = '500 15px monospace'
    ctx.fillText(STORIES.find(item => item.id === preset)?.label.toUpperCase() ?? 'YOUR STORY', 64, 76)

    const count = portraits.length
    const blockWidth = count === 2 ? 520 : 900
    const blockHeight = 430
    const separation = preset === 'hug' ? 12 : preset === 'heartbreak' ? 180 : 66
    const total = count === 2 ? blockWidth * 2 + separation : blockWidth
    const start = (width - total) / 2
    const move = count === 2 ? Math.sin(t * Math.PI) * (preset === 'hug' ? 32 : preset === 'propose' ? 8 : 0) : 0
    portraits.forEach((portrait, index) => {
      const lines = portrait.split('\n').filter(Boolean)
      const x = count === 2 ? start + index * (blockWidth + separation) + (index === 0 ? move : -move) : start
      const fontSize = count === 2 ? 7 : 9
      ctx.font = `${fontSize}px "Courier New", monospace`
      ctx.textBaseline = 'top'
      lines.slice(0, 58).forEach((line, row) => {
        ctx.fillStyle = row % 11 === Math.floor(frame / 8) % 11 ? '#efffdc' : '#b9d8a2'
        ctx.fillText(line, x, 128 + row * (count === 2 ? 7.3 : 7.8))
      })
    })

    const center = width / 2
    ctx.textAlign = 'center'
    if (preset === 'propose') {
      const scale = 1 + Math.sin(frame / 6) * 0.08
      ctx.save(); ctx.translate(center, 588); ctx.scale(scale, scale)
      ctx.font = '56px serif'; ctx.fillStyle = '#ffc98a'; ctx.fillText('♡', 0, 0); ctx.restore()
      ctx.font = '15px monospace'; ctx.fillStyle = '#f2e5d0'; ctx.fillText('WILL YOU?', center, 630)
    } else if (preset === 'hug') {
      ctx.font = '44px serif'; ctx.fillStyle = '#ff9db7'; ctx.fillText('♥', center, 590 + Math.sin(frame / 5) * 5)
    } else if (preset === 'heartbreak') {
      ctx.font = '48px serif'; ctx.fillStyle = '#a9b5c8'; ctx.fillText('♡', center, 590)
      ctx.font = '13px monospace'; ctx.fillText('SOME DISTANCE, SOME MEMORIES', center, 630)
    } else if (preset === 'cry') {
      ctx.font = '24px serif'; ctx.fillStyle = '#80caff'
      for (let i = 0; i < 10; i++) ctx.fillText('·', 100 + i * 120, 130 + ((frame * 5 + i * 37) % 480))
    } else if (preset === 'celebrate') {
      const symbols = ['✳', '✦', '·', '✧', '＋']
      ctx.font = '25px serif'
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = i % 2 ? '#b7ff5a' : '#ffcb78'
        ctx.fillText(symbols[i % symbols.length], 80 + ((i * 193 + frame * (i % 3 + 1)) % 1120), 120 + ((i * 71 + frame * 4) % 520))
      }
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#80907a'; ctx.font = '11px monospace'
    ctx.fillText('A MOMENT, MADE FROM YOUR ORIGINAL PHOTOS', 64, height - 58)
  }

  const createVideo = () => {
    const canvas = canvasRef.current
    if (!canvas || !ascii.length || !('MediaRecorder' in window)) {
      setMessage('Video recording is not supported in this browser')
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    setBusy(true)
    setVideo(null)
    setMessage('Creating your video preview…')
    canvas.width = 1280
    canvas.height = 720
    const stream = canvas.captureStream(24)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: BlobPart[] = []
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onerror = () => { stream.getTracks().forEach(track => track.stop()); setBusy(false); setMessage('Video export failed. Please try again.') }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' })
      const url = URL.createObjectURL(blob)
      setVideo({ url, name: `ascii-tales-${story}.webm` })
      stream.getTracks().forEach(track => track.stop())
      setBusy(false)
      setMessage('Video preview ready — play it before downloading')
    }
    recorder.start()
    let frame = 0
    const interval = window.setInterval(() => {
      drawStoryFrame(ctx, frame++, ascii, story)
      if (frame >= 144) { window.clearInterval(interval); recorder.stop() }
    }, 1000 / 24)
  }

  const downloadVideo = () => {
    if (!video) return
    const link = document.createElement('a')
    link.href = video.url
    link.download = video.name
    link.click()
  }

  const stats = useMemo(() => ascii.length ? { rows: ascii[0].split('\n').filter(Boolean).length } : null, [ascii])
  const needsTwo = story !== 'portrait'
  const canExport = ascii.length > 0 && (!needsTwo || ascii.length > 1)

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">A</span><span>ASCII<span className="brand-light">TALES</span></span></a>
        <span className="top-note"><i /> PRIVATE BY DESIGN · PROCESSED ON YOUR DEVICE</span>
        <a className="github-link" href="https://github.com/SoumyaInfy/ascii_image" target="_blank" rel="noreferrer">GITHUB ↗</a>
      </header>

      <section className="hero">
        <div className="eyebrow"><span>03</span> GIVE YOUR PIXELS A STORY</div>
        <h1>Two photos.<br /><em>A thousand little moments.</em></h1>
        <p className="intro">Bring two portraits together, choose a moment, and turn it into<br />an animated ASCII story you can preview and download.</p>
      </section>

      <section className="story-layout">
        <aside className="control-panel">
          <div className="panel-heading"><span>YOUR CHARACTERS</span><span className="step-count">01 / 03</span></div>
          <div className="character-slots">
            {[0, 1].map(index => (
              <div className="character-slot" key={index}>
                <button className="character-upload" onClick={() => inputRefs[index].current?.click()}>
                  {characters[index] ? <img src={characters[index].url} alt={`Character ${index + 1} preview`} /> : <span className="slot-plus">＋</span>}
                  <span className="slot-label">{characters[index] ? `CHARACTER 0${index + 1}` : `ADD CHARACTER 0${index + 1}`}</span>
                </button>
                <input ref={inputRefs[index]} type="file" accept="image/*" hidden onChange={event => handleFile(event.target.files?.[0], index)} />
                <span className="character-name">{characters[index]?.name ?? 'Upload a portrait'}</span>
              </div>
            ))}
          </div>
          <div className="panel-heading story-heading"><span>CHOOSE A MOMENT</span><span className="step-count">02 / 03</span></div>
          <div className="story-options">
            {STORIES.map(item => (
              <button key={item.id} className={story === item.id ? 'story-option active' : 'story-option'} onClick={() => { setStory(item.id); setVideo(null) }}>
                <span className="story-symbol">{item.symbol}</span><span><strong>{item.label}</strong><small>{item.description}</small></span><span className="option-arrow">↗</span>
              </button>
            ))}
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="density">FACE DETAIL</label><output>{settings.columns} cols</output></div>
            <input id="density" type="range" min="72" max="200" value={settings.columns} onChange={event => { setSettings(s => ({ ...s, columns: Number(event.target.value) })); setVideo(null) }} />
            <div className="range-labels"><span>SMOOTHER</span><span>MORE FACIAL DETAIL</span></div>
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="zoom">PORTRAIT ZOOM</label><output>{settings.zoom.toFixed(1)}×</output></div>
            <input id="zoom" type="range" min="1" max="3" step="0.05" value={settings.zoom} onChange={event => { setSettings(s => ({ ...s, zoom: Number(event.target.value) })); setVideo(null) }} />
            <div className="range-labels"><span>FULL PHOTO</span><span>EYE / FACE DETAIL</span></div>
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="focus-x">HORIZONTAL FRAMING</label><output>{settings.focusX}%</output></div>
            <input id="focus-x" type="range" min="0" max="100" value={settings.focusX} onChange={event => { setSettings(s => ({ ...s, focusX: Number(event.target.value) })); setVideo(null) }} />
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="focus">VERTICAL FRAMING</label><output>{settings.focusY}%</output></div>
            <input id="focus" type="range" min="0" max="100" value={settings.focusY} onChange={event => { setSettings(s => ({ ...s, focusY: Number(event.target.value) })); setVideo(null) }} />
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="contrast">FACIAL CONTRAST</label><output>{settings.contrast.toFixed(2)}×</output></div>
            <input id="contrast" type="range" min="0.8" max="1.8" step="0.05" value={settings.contrast} onChange={event => { setSettings(s => ({ ...s, contrast: Number(event.target.value) })); setVideo(null) }} />
          </div>
          <div className="panel-foot"><span className="status-dot" /> {message}</div>
        </aside>

        <section className="preview-panel">
          <div className="preview-toolbar"><div><span className="live-dot" /> STORY PREVIEW</div><span>{ascii.length ? 'ASCII PORTRAITS' : 'AWAITING PORTRAITS'}</span></div>
          <div className={ascii.length > 1 ? 'story-stage duo' : 'story-stage'}>
            {ascii.length ? ascii.map((portrait, index) => <pre key={index} className="ascii-output">{portrait}</pre>) : <div className="empty-state"><div className="empty-glyph">A<span>✳</span></div><strong>Your story starts with a photo.</strong><p>Add one or two portraits to see them become ASCII.</p></div>}
            {ascii.length > 1 && <span className="preview-heart">♡</span>}
          </div>
          <div className="preview-caption"><span>{STORIES.find(item => item.id === story)?.description.toUpperCase()}</span><span>PREVIEW · ORIGINAL PHOTO PIXELS</span></div>
          <div className="export-row">
            <button className="export-primary" onClick={createVideo} disabled={!canExport || busy}>{busy ? 'CREATING PREVIEW…' : video ? '↻ RECREATE VIDEO PREVIEW' : '▶ CREATE VIDEO PREVIEW'} <span>↗</span></button>
            <button className="export-secondary" onClick={downloadVideo} disabled={!video}>↓ DOWNLOAD VIDEO</button>
          </div>
          {video && <div className="video-preview">
            <div className="video-preview-heading"><span><i /> VIDEO PREVIEW READY</span><span>WEBM · 6 SEC</span></div>
            <video key={video.url} src={video.url} controls playsInline />
          </div>}
          <p className="export-hint">{needsTwo && ascii.length < 2 ? 'Add a second portrait to unlock this story.' : video ? 'Play the video above. Download it when you are happy with the result.' : 'Create a video preview first. You can watch it here before downloading.'}</p>
        </section>
      </section>
      <canvas ref={canvasRef} className="render-canvas" />
    </main>
  )
}
export default App
