import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const RAMP = '  .,:;irsXA253hMHGS#9B&@'
type RenderSettings = { columns: number; contrast: number; brightness: number; invert: boolean }
type StoryPreset = 'portrait' | 'propose' | 'hug' | 'heartbreak' | 'cry' | 'celebrate'
type Character = { url: string; name: string; ascii: string }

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
      const height = Math.max(1, Math.round(width * image.height / image.width * 0.48))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) { reject(new Error('Canvas is unavailable')); return }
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
      resolve(output)
    }
    image.onerror = () => reject(new Error('Could not read that image'))
    image.src = url
  })
}

function App() {
  const [characters, setCharacters] = useState<Character[]>([])
  const [ascii, setAscii] = useState<string[]>([])
  const [settings, setSettings] = useState<RenderSettings>({ columns: 84, contrast: 1.15, brightness: 0, invert: false })
  const [story, setStory] = useState<StoryPreset>('portrait')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Add one or two photos to begin')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)]

  useEffect(() => () => { characters.forEach(character => URL.revokeObjectURL(character.url)) }, [characters])

  useEffect(() => {
    let active = true
    if (!characters.length) { setAscii([]); return }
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
    const url = URL.createObjectURL(file)
    setCharacters(current => {
      const next = [...current]
      const previous = next[index]
      if (previous) URL.revokeObjectURL(previous.url)
      next[index] = { url, name: file.name, ascii: '' }
      return next.slice(0, Math.max(current.length, index + 1))
    })
    setStory(index === 1 ? 'propose' : story)
    setMessage('Rendering your photo…')
  }

  const downloadText = () => {
    if (!ascii.length) return
    const text = ascii.map((portrait, index) => `CHARACTER ${index + 1}\n\n${portrait}`).join('\n\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'ascii-tales.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  const drawStoryFrame = (ctx: CanvasRenderingContext2D, frame: number, portraits: string[], preset: StoryPreset) => {
    const width = ctx.canvas.width
    const height = ctx.canvas.height
    ctx.fillStyle = '#080b09'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#b7ff5a'
    ctx.font = '500 18px monospace'
    ctx.fillText('ASCII TALES  /  ' + (STORIES.find(item => item.id === preset)?.label.toUpperCase() ?? 'YOUR STORY'), 72, 66)
    ctx.fillStyle = '#72816f'
    ctx.font = '12px monospace'
    ctx.fillText('A MOMENT, MADE OF CHARACTERS', 72, 91)

    const count = portraits.length
    const gap = count === 2 ? (preset === 'hug' ? 16 : preset === 'heartbreak' ? 170 : 72) : 0
    const blockWidth = count === 2 ? 520 : 820
    const startX = count === 2 ? (width - (blockWidth * 2 + gap)) / 2 : (width - blockWidth) / 2
    const pulse = Math.sin(frame / 8) * 3
    portraits.forEach((portrait, index) => {
      const lines = portrait.split('\n').filter(Boolean)
      const x = count === 2 ? startX + index * (blockWidth + gap) + (index === 0 ? -pulse : pulse) : startX
      ctx.font = '8px "Courier New", monospace'
      lines.slice(0, 62).forEach((line, row) => {
        ctx.fillStyle = row % 7 === Math.floor(frame / 6) % 7 ? '#e5ffbd' : '#a9c28d'
        ctx.fillText(line, x, 150 + row * 9)
      })
    })

    const center = width / 2
    ctx.textAlign = 'center'
    if (preset === 'propose') {
      ctx.font = '54px serif'
      ctx.fillStyle = '#ffcb78'
      ctx.fillText('♡', center, 570 + Math.sin(frame / 5) * 9)
      ctx.font = '16px monospace'
      ctx.fillStyle = '#f0d7b4'
      ctx.fillText('WILL YOU?', center, 620)
    } else if (preset === 'hug') {
      ctx.font = '42px serif'
      ctx.fillStyle = '#ff9bb2'
      ctx.fillText('♥', center, 590 + Math.sin(frame / 5) * 5)
    } else if (preset === 'heartbreak') {
      ctx.font = '48px serif'
      ctx.fillStyle = '#a9b5c8'
      ctx.fillText('♡', center, 590)
      ctx.font = '15px monospace'
      ctx.fillText('SOME DISTANCE, SOME MEMORIES', center, 630)
    } else if (preset === 'cry') {
      ctx.font = '26px serif'
      ctx.fillStyle = '#80caff'
      for (let i = 0; i < 9; i++) ctx.fillText('·', 160 + i * 120, 180 + ((frame * 7 + i * 43) % 400))
    } else if (preset === 'celebrate') {
      const symbols = ['✳', '✦', '·', '✧', '＋']
      ctx.font = '28px serif'
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = i % 2 ? '#b7ff5a' : '#ffcb78'
        ctx.fillText(symbols[i % symbols.length], 90 + ((i * 193 + frame * (i % 3 + 1)) % 1100), 140 + ((i * 71 + frame * 4) % 520))
      }
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = '#667363'
    ctx.font = '12px monospace'
    ctx.fillText('CREATED FROM YOUR ORIGINAL PHOTO PIXELS', 72, height - 46)
  }

  const downloadVideo = () => {
    const canvas = canvasRef.current
    if (!canvas || !ascii.length || !('MediaRecorder' in window)) {
      setMessage('Video recording is not supported in this browser')
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    setBusy(true)
    setMessage('Recording your story…')
    canvas.width = 1280
    canvas.height = 720
    const stream = canvas.captureStream(24)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: BlobPart[] = []
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onerror = () => { setBusy(false); setMessage('Video export failed. Please try again.') }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `ascii-tales-${story}.webm`
      link.click()
      URL.revokeObjectURL(url)
      stream.getTracks().forEach(track => track.stop())
      setBusy(false)
      setMessage('Your story video is ready · WebM')
    }
    recorder.start()
    let frame = 0
    const interval = window.setInterval(() => {
      drawStoryFrame(ctx, frame++, ascii, story)
      if (frame >= 144) { window.clearInterval(interval); recorder.stop() }
    }, 1000 / 24)
  }

  const stats = useMemo(() => ascii.length ? { rows: ascii[0].split('\n').filter(Boolean).length, chars: ascii.reduce((sum, item) => sum + item.replace(/\n/g, '').length, 0) } : null, [ascii])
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
        <div className="eyebrow"><span>02</span> GIVE YOUR PIXELS A STORY</div>
        <h1>Two photos.<br /><em>A thousand little moments.</em></h1>
        <p className="intro">Bring two portraits together, choose a moment, and turn it into<br />an animated ASCII story you can download and share.</p>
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
              <button key={item.id} className={story === item.id ? 'story-option active' : 'story-option'} onClick={() => setStory(item.id)}>
                <span className="story-symbol">{item.symbol}</span><span><strong>{item.label}</strong><small>{item.description}</small></span><span className="option-arrow">↗</span>
              </button>
            ))}
          </div>
          <div className="control-group compact-control">
            <div className="control-title"><label htmlFor="density">ASCII DETAIL</label><output>{settings.columns} cols</output></div>
            <input id="density" type="range" min="48" max="112" value={settings.columns} onChange={event => setSettings(s => ({ ...s, columns: Number(event.target.value) }))} />
          </div>
          <div className="panel-foot"><span className="status-dot" /> {message}</div>
        </aside>

        <section className="preview-panel">
          <div className="preview-toolbar"><div><span className="live-dot" /> STORY PREVIEW</div><span>{stats ? `${stats.chars.toLocaleString()} CHARACTERS` : 'AWAITING PORTRAITS'}</span></div>
          <div className={ascii.length > 1 ? 'story-stage duo' : 'story-stage'}>
            {ascii.length ? ascii.map((portrait, index) => <pre key={index} className="ascii-output">{portrait}</pre>) : <div className="empty-state"><div className="empty-glyph">A<span>✳</span></div><strong>Your story starts with a photo.</strong><p>Add one or two portraits to see them become ASCII.</p></div>}
            {ascii.length > 1 && <span className="preview-heart">♡</span>}
          </div>
          <div className="preview-caption"><span>{STORIES.find(item => item.id === story)?.description.toUpperCase()}</span><span>02 — PIXELS IN MOTION</span></div>
          <div className="export-row">
            <button className="export-secondary" onClick={downloadText} disabled={!ascii.length}>↓ DOWNLOAD .TXT</button>
            <button className="export-primary" onClick={downloadVideo} disabled={!canExport || busy}>{busy ? 'RECORDING…' : '↓ DOWNLOAD STORY VIDEO'} <span>↗</span></button>
          </div>
          <p className="export-hint">{needsTwo && ascii.length < 2 ? 'Add a second portrait to unlock this story.' : 'Exports a 6-second animated WebM video, rendered locally in your browser.'}</p>
        </section>
      </section>
      <footer><span>ASCII TALES <span className="footer-muted">— A SMALL EXPERIMENT IN PIXELS & TYPE</span></span><span>MADE TO BE SHARED <span className="footer-star">✳</span></span></footer>
      <canvas ref={canvasRef} className="render-canvas" />
    </main>
  )
}
export default App
