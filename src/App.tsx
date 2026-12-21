import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import './App.css'

type Drone = { x: number; y: number; portraitX: number; portraitY: number; heartX: number; heartY: number; size: number; phase: number; brightness: number }
type Dot = { x: number; y: number }
type Scene = 'idle' | 'forming' | 'portrait' | 'heart' | 'hisPortrait' | 'proposal'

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

function circleDots(cx: number, cy: number, radius: number, spacing = 7, start = 0, end = Math.PI * 2): Dot[] {
  const count = Math.max(8, Math.ceil(Math.abs(end - start) * radius / spacing))
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = start + (end - start) * i / count
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius }
  })
}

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
  const hisFaceRef = useRef<Dot[]>([])
  const audioRef = useRef<AudioContext | null>(null)
  const soundEnabledRef = useRef(true)
  const lastRocketCycleRef = useRef(-1)
  const lastBurstCycleRef = useRef(-1)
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
  const [soundOn, setSoundOn] = useState(true)

  const makeHisPortrait = () => {
    // Precomputed drone coordinates generated from the supplied front-facing
    // reference photo. Only point coordinates are embedded; the source photo
    // itself is not shipped with the app.
    const encoded = 'aAR0BH4EiARSBlwGZgZvBn4GigaUBksIWQhhCGsIdwiACIoImQigCEgKVQpeCm0KfAqDCo0KmQqnCj8MSwxVDF4MaAx0DIAMigyUDJ4MrAw8DkgOVQ5cDmYObw5+Do0Olg6eDqcOtA46EEQQUhBcEGgQchB+EIgQkRCeEKcQthA3EkESSxJVEmESbRJ5EoMSjRKUEp4SqhK2EsASNRQ/FE0UVxRhFG0UfBSFFI8UmxSlFK8UuxQuFjoWRBZSFl4WaBZvFnkWhRaUFp4WpxavFrgWwhYzGDwYRhhNGFkYaBhyGHwYhRiNGJYYpRivGLgYwhjJGCkaNxpGGlAaWRpjGm0afBqFGo8amRqiGq8auxrHGiEcKxwzHEEcUBxZHGMcbxx3HIUckRybHKUcrxy4HMccHR4pHjMePB5EHk0eWR5mHm8efB6DHo0emx6lHq8euB7CHtEeJCAzIDwgRiBNIFkgYyByIHwghSCNIJYgpSCxILsgxSDMINYgJiIwIj8iSyJVIl4ibSJ8IogikSKZIqIirCK4IsUiziLWIh8kKSQzJDwkSCRVJF4kaCR0JIMkkSSZJKIkrCS2JMIk0STYJCEmLiY3JkEmSyZSJl4mayZ0JoAmiiaUJqImrCa4JsUm0SbaJh0oJigzKD8oSChSKGEociiDKJEoniinKLYowCjMKNooGiouKjcqRCpQKl4qbSqAKpEqniqqKrQqwCrJKtMq3yowLDosRCxQLGEsjSylLLEsvSzHLNYs3ywrLzcvQS9LL1kvpS+2L8AvzC/YLx8xKzE1MUQxrzG7McUxzjHYMSYzMDM3M0YzuDPHM9Mz3TMuNTc1dzXANck12DUpNzc3rDfCN8w32DcmOTM5WTm9Ocw52DkkOy47NzvFO9M73TsuPTc9yT3YPSk/Mz9LP6w/yT/YPyRBMEFLQYhBp0HJQdNB3UEfQytDNUNmQ4NDxUPMQ9pDEEUaRSZFNUVeRXdFokXMRdZFE0cdRylHM0dQR29HiEebR6pHzEfWRxNJJkkuSVlJaEl5SZ5JrEnFSdNJDksYSyZLM0tjS3RLiEugS7FLzEvWSxNNHU0pTTdNdE2NTaBNwE3MTdZNFU8dTylPNU9tT41Plk+iT7FPzE/WTxNRJFErUTVRaFF3UYhRllGlUbRRxVHTURBTH1MmUzdTclOIU5lTr1O4U8xT2lMYVSFVLlU1VWtVilWZVapVx1XOVdhVGFchVytXN1deV29XjVeiV7FXzlfWVxNZIVkuWWFZd1mPWa9ZyVnTWRBbH1smW2FbilusW85b2FsTXiZeMF5rXqde014MYB9gKWBGYG9gg2CsYLtg2GAVYiRiQWJLYldicmKqYrZi0WIOZB9kK2RGZFVkXmRmZHJklmSgZKpktmTAZM5kEGYhZjBmRGZNZlxmZmZ0ZpRmnmalZrFmvWbRZhBoH2gpaDpoRmhVaGNobWh0aJRoomisaLZowGjHaA5qHWorakFqTWpVal5qbWqIapZqomqsarhqwmrTahhsJGwrbERsV2xhbGtseWyKbJZsoGyqbLZsyWzWbBhuJm4wbkhuVW5jbm1ugG6Rbp5uqm6xbr1u024OcBpwKXBEcFdwb3B+cJFwoHCqcLRwwnAMchVyJHIrckRyVXJhcn5yjXKUcqJytHLCcgx0GHQfdCt0QXRQdFl0Y3RrdI10lnSgdKp0tnTRdBB2HXYrdkR2TXZVdmN2bXaKdpl2pXasdrZ2wHYQeB94LnhBeE14V3hjeHR4hXiNeJl4onixeLt40XjneAx6FXofeit6QXpLelV6XnpreoN6j3qWeqV6r3q7es562Hrfeul6DnwdfCZ8MHxEfFd8YXx3fI18mXygfKx8u3zMfNp85HzsfBN+HX4rfjx+TX5XfmN+cn6IfpR+oH6qfrZ+xX7TfuJ+7H4QgBqAJoAwgEiAXoBrgIOAjYCZgKeAtoDAgNGA2oDngBWCH4IpgkiCWYJogoOCj4KWgqWCtILMgtiC54IThCGEK4RIhF6EaIRyhI2EnoSvhL2E04TihA6GHYYmhk2GWYZjhnmGioaZhqyGtobOhtqG7oYViCGIK4hciIWIlIixiM6I3YjniBqKJIowimGKb4qNipuKzoraiueKFY0hjS6NYY2FjZSNrI3MjdiN5I0Qjx+PK49Lj4CPj4+gj8eP04/aj+mPFZEfkSmRNZFrkYiRlJHJkdOR3ZHnkRiTJJMzk3yTjZObk86T2pPnkxqVKZUzlYCVj5XCldiV55UVlyGXLpdyl4qXmZfOl9qX6ZcdmSaZM5ltmYqZm5nRmdqZ5JkYmyabMJtvm4qbmZvHm9Gb35vpmx2dK508nWidiJ2RnZ6dwp3JndOd4p0YnyGfLp81n2Gfa5+In5Sfr5/Fn86f2J/knx2hKaEzoT+hY6FyoYqhm6G9oc6h2qHnoSGjN6M/o2OjfqOUo7SjwqPOo92jFaUkpTOlXqV+pY+lm6XApcml06XfpRqnJKczp0SniKebp7unyafTp92nHakmqTOpPKljqYOplqmgqcCpzqndqeepIaspqzerY6tyq4Orj6uWq7uryavYq+erH60wrWatdK2IrZatwq3JrditGq8krzOvPK9jr3evha+Ur6yvya/Tr92vHbEwsTqxbbF3sYCxirG4scex0bHasRqzJrM3s1WzcrN8s4Wzj7Ois8Kz0bPdsx21KbU1tUG1aLVytXy1irWUtaW1wLXJtdO137Uhtyu3Nbc8t2a3crd8t4W3j7ebt6W3r7e9t8m32Lfftx+6N7pEulW6b7p3uoC6irqUuqC6r7q9usm607riuia8P7xSvF68bbx8vIi8kbyZvKe8trzCvM682LwdvjO+PL5XvmG+bb50vn6+jb6ZvqK+rL60vsK+0b7aviTAOsBBwFDAWcBowHLAfMCDwI/AnsCswLbAwsDMwNrANcJBwk3CV8Jhwm/CfMKIwpHCm8KlwrTCvcLHwtHC3cImxD/EUMRcxGjEdMR8xIrElMSexKrEtsTAxMzE1sQ1xj/GSMZQxl7GaMZyxnzGhcaRxqDGqsa4xsLGzsbYxjzIRshSyF7Ib8h5yIjIlsilyLHIu8jCyMzI2MhBykvKVcpcymvKiMqZyq/KvcrFytPKN8xBzE3MWcxtzIDMpcyvzLvMx8zRzDPOP85LzlXOpc6szrbOws7OzjfQQdBI0FLQd9CA0IrQltCl0LTQvdDJ0C7SPNJI0lLSXNJ30oXSj9Ke0qzSu9LH0tHSN9Q/1EjUVdRr1HfUgNSP1KLUrNS21MDUzNQ11j/WSNZS1lzWd9Z+1orWoNas1rbWwNbJ1jrYSNhS2F7Yd9iA2I3Yotis2LvYxdjM2DraSNpV2l7ad9p+2o3aoNqq2rbaxdo33ETcTdxc3HTcgNyK3KLcrNy43MXcPN5G3lDeXN5y3nzeit6Z3qLesd673sXeP+BI4FLgXOBo4HfgheCN4JngouCv4Lvgx+BE4lLiXuJr4nfiheKU4p7ip+K04r3iP+RL5FXkYeRv5Hnkg+SP5J7kquS05MDkROZN5lfmYeZt5nzmheaR5pvmpeax5r3mSOlV6V7paOl06YPpj+mW6aDpqum06cLpUute62jrcut+64jrluug66rrtOtN7VztaO1y7Xzthe2P7ZntrO207VzvZu9v73zviO+P75nvou9Z8WjxcvF58YXxlPGe8Wbzb/N384DzivOU82/1fPWD9Y31cvd89433hfmA+w=='
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0))
    const dots: Dot[] = []
    for (let i=0;i<bytes.length;i+=2) {
      dots.push({ x: 420 + (bytes[i] / 255) * 440, y: 55 + (bytes[i+1] / 255) * 500 })
    }
    hisFaceRef.current = dots
  }

  const getAudio = () => {
    if (!audioRef.current) {
      const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioCtor) audioRef.current = new AudioCtor()
    }
    return audioRef.current
  }

  const playRocketSound = () => {
    if (!soundEnabledRef.current) return
    const audio = getAudio()
    if (!audio) return
    void audio.resume()
    const now = audio.currentTime
    // A soft rising, airy tone rather than broadband noise.
    const osc = audio.createOscillator(), shimmer = audio.createOscillator(), gain = audio.createGain()
    osc.type = 'sine'; osc.frequency.setValueAtTime(260, now); osc.frequency.exponentialRampToValueAtTime(920, now + 1.05)
    shimmer.type = 'sine'; shimmer.frequency.setValueAtTime(520, now); shimmer.frequency.exponentialRampToValueAtTime(1840, now + 1.05)
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.075, now + .18); gain.gain.exponentialRampToValueAtTime(.0001, now + 1.12)
    osc.connect(gain); shimmer.connect(gain); gain.connect(audio.destination)
    osc.start(now); shimmer.start(now); osc.stop(now + 1.15); shimmer.stop(now + 1.15)
  }

  const playBurstSound = () => {
    if (!soundEnabledRef.current) return
    const audio = getAudio()
    if (!audio) return
    void audio.resume()
    const now = audio.currentTime
    // Layered bell-like partials create a short, bright sparkle.
    ;[523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const osc = audio.createOscillator(), gain = audio.createGain()
      osc.type = 'sine'; osc.frequency.setValueAtTime(frequency, now)
      const delay = index * .035
      gain.gain.setValueAtTime(.0001, now + delay)
      gain.gain.exponentialRampToValueAtTime(.055 / (index + 1), now + delay + .025)
      gain.gain.exponentialRampToValueAtTime(.0001, now + .95 + delay)
      osc.connect(gain); gain.connect(audio.destination)
      osc.start(now + delay); osc.stop(now + 1.02 + delay)
    })
  }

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
    // Expand the face oval more generously: keep the complete hairline, ears
    // and jaw so the final silhouette follows the uploaded portrait, not a tight mask.
    const polygon = raw.map(p => ({
      x: Math.max(0, Math.min(1, center.x + (p.x - center.x) * 1.32)),
      y: Math.max(0, Math.min(1, center.y + (p.y - center.y) * (p.y < center.y ? 1.48 : 1.18) - (p.y < center.y ? .045 : 0))),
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
    const boxW = 500, boxH = 550
    const aspect = cropW / cropH
    const drawW = aspect > boxW / boxH ? boxW : boxH * aspect
    const drawH = aspect > boxW / boxH ? boxW / aspect : boxH
    const cols = Math.max(150, Math.round(drawW / 2.45))
    const rows = Math.max(165, Math.round(drawH / 2.45))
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
    for (let y = 3; y < rows - 3; y += 3) {
      for (let x = 3; x < cols - 3; x += 3) {
        const imageX = minX + (x / cols) * (maxX - minX)
        const imageY = minY + (y / rows) * (maxY - minY)
        if (!pointInPolygon(imageX, imageY, polygon)) continue
        const at = (xx: number, yy: number) => gray[yy * cols + xx]
        const luminance = at(x, y)
        const gx = Math.abs(at(x + 1, y) - at(x - 1, y))
        const gy = Math.abs(at(x, y + 1) - at(x, y - 1))
        const contrast = Math.abs(luminance - (at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2)) / 4)
        const detail = Math.hypot(gx, gy)
        // Sample the actual tonal structure instead of drawing a regular dot grid.
        // Bright skin, eyes, hair highlights and strong edges receive more drones;
        // dark areas stay sparse, preserving shadows and facial separation.
        const featureScore = (1 - luminance) * .22 + detail * 2.1 + contrast * 1.45
        const threshold = .34 + ((x * 37 + y * 61) % 17) / 100
        if (featureScore < threshold) continue
        const brightness = .58 + Math.min(.38, luminance * .18 + detail * 1.8 + contrast * 1.1)
        const px = left + (x + .5) * cellW
        const py = top + (y + .5) * cellH
        const t = Math.random() * Math.PI * 2
        const hx = 16 * Math.pow(Math.sin(t), 3)
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)
        drones.push({
          x: Math.random() * W, y: Math.random() * H,
          portraitX: px, portraitY: py,
          heartX: 640 + hx * 13, heartY: 280 - hy * 13,
          size: 1.05 + Math.random() * .45,
          phase: Math.random() * Math.PI * 2,
          brightness,
        })
      }
    }
    if (drones.length < 350) return false
    dronesRef.current = drones
    makeHisPortrait()
    // Keep the heart high and compact so the couple has a clear stage beneath it.
    heartRef.current = lineDots(Array.from({ length: 161 }, (_, i) => {
      const t = (i / 160) * Math.PI * 2
      const x = 640 + 145 * Math.pow(Math.sin(t), 3)
      const y = 225 - 9.5 * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t))
      return [x, y] as [number, number]
    }), 7)

    // Proposal tableau: a standing woman at left and a kneeling man at right,
    // facing one another. Each contour is a separate, evenly spaced drone path.
    const proposalLines: [number, number][][] = [
      // Woman: neck, shoulders, fitted upper body and flowing dress.
      [[520, 462], [520, 478], [500, 484], [486, 500], [482, 535]],
      [[520, 478], [540, 484], [554, 502], [558, 535]],
      [[500, 484], [504, 520], [514, 540], [520, 550]],
      [[540, 484], [536, 520], [526, 540], [520, 550]],
      [[504, 520], [486, 560], [472, 620], [568, 620], [548, 560], [536, 520]],
      [[482, 500], [466, 530], [466, 560], [480, 570]],
      [[554, 502], [574, 520], [596, 526], [608, 520]],
      [[495, 620], [492, 652], [490, 675]],
      [[545, 620], [548, 652], [552, 675]],
      // Man: leaning torso, one knee down, one foot planted.
      [[665, 500], [660, 520], [648, 545], [630, 568], [650, 580], [690, 584]],
      [[648, 545], [675, 555], [704, 574], [716, 592]],
      [[650, 580], [628, 604], [612, 615], [650, 618]],
      [[690, 584], [716, 592], [724, 620], [726, 652]],
      [[630, 568], [608, 548], [590, 530]],
      [[648, 545], [624, 536], [604, 526]],
      // Forearm and hand offering the ring.
      [[604, 526], [590, 520], [580, 520]],
      [[665, 520], [686, 536], [700, 548]],
    ]
    const womanHead = circleDots(520, 438, 21, 6, Math.PI * .08, Math.PI * 1.92)
    const manHead = circleDots(667, 484, 18, 6, Math.PI * .12, Math.PI * 1.88)
    const womanHair = lineDots([[500, 434], [500, 420], [510, 411], [528, 409], [542, 420], [542, 439]], 6)
    const manHair = lineDots([[650, 480], [652, 468], [664, 463], [678, 468], [684, 480]], 6)
    const ring = [
      ...circleDots(578, 510, 7, 3),
      ...lineDots([[578, 502], [573, 494], [578, 489], [583, 494], [578, 502]], 3),
    ]
    const proposalContours = proposalLines.flatMap(points => lineDots(points, 6))
    proposalRef.current = [
      ...womanHead, ...manHead, ...womanHair, ...manHair, ...ring, ...proposalContours,
      { x: 520, y: 438 }, { x: 667, y: 484 },
    ]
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
      // Two rockets per cycle: a visible rising trail followed by a wide,
      // multi-ring burst with falling gold/white sparks.
      const cycleIndex = Math.floor(time / 5600)
      const cycle = time % 5600
      const launchAt = 900
      const launchDuration = 1050
      const burstAt = launchAt + launchDuration
      const burstDuration = 1900
      const cx = 240 + (cycleIndex * 373) % 800
      const cy = 115 + (cycleIndex * 71) % 115
      if (cycle >= launchAt && cycle < launchAt + 90 && lastRocketCycleRef.current !== cycleIndex) { lastRocketCycleRef.current = cycleIndex; playRocketSound() }
      if (cycle >= burstAt && cycle < burstAt + 90 && lastBurstCycleRef.current !== cycleIndex) { lastBurstCycleRef.current = cycleIndex; playBurstSound() }
      if (cycle >= launchAt && cycle < burstAt) {
        const p = (cycle-launchAt)/launchDuration
        const x = cx + Math.sin(p*2.2)*24
        const y = H - 35 - p*(H- cy-35)
        for(let i=0;i<18;i++){
          const tail=p-i*.012
          if(tail<0)continue
          ctx.beginPath();ctx.fillStyle=`rgba(255,218,164,${Math.max(0,.8-i*.04)})`
          ctx.shadowColor='#ffd59b';ctx.shadowBlur=10
          ctx.arc(x+Math.sin(i*1.7)*2,y+i*7,Math.max(.7,2-i*.06),0,Math.PI*2);ctx.fill()
        }
        ctx.shadowBlur=0
      } else if(cycle>=burstAt && cycle<burstAt+burstDuration) {
        const p=(cycle-burstAt)/burstDuration
        for(let i=0;i<96;i++){
          const a=i*Math.PI*2/96
          const speed=34+(i%7)*7
          const radius=p*speed
          const fall=p*p*78
          const alpha=Math.max(0,1-p)
          ctx.beginPath();ctx.fillStyle=i%4===0?`rgba(255,205,135,${alpha})`:`rgba(248,251,255,${alpha*.92})`
          ctx.shadowColor=i%4===0?'#ffc779':'#ffffff';ctx.shadowBlur=8
          ctx.arc(cx+Math.cos(a)*radius,cy+Math.sin(a)*radius+fall,Math.max(.65,1.9-p),0,Math.PI*2);ctx.fill()
        }
        ctx.shadowBlur=0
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
      } else if (current === 'hisPortrait') {
        // Kept as a transition-only legacy state; the full show now moves
        // directly from the heart into the two-person proposal tableau.
        drawLights(hisFaceRef.current, now, 1.75)
      } else if (current === 'proposal') {
        // Bring both drone portraits together above the proposal scene.
        drones.forEach(d => {
          const x = 405 + (d.portraitX - 390) * .48
          const y = 110 + (d.portraitY - 55) * .48
          ctx.beginPath(); ctx.fillStyle = `rgba(250,252,255,${d.brightness})`
          ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 4
          ctx.arc(x, y, Math.max(.8, d.size * .72), 0, Math.PI * 2); ctx.fill()
        })
        hisFaceRef.current.forEach(p => {
          const x = 875 + (p.x - 640) * .48
          const y = 110 + (p.y - 305) * .48
          ctx.beginPath(); ctx.fillStyle = 'rgba(250,252,255,.92)'
          ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 4
          ctx.arc(x, y, 1.05, 0, Math.PI * 2); ctx.fill()
        })
        ctx.shadowBlur = 0
        drawLights(proposalRef.current, now, 1.9)
        // Expanding circular halo and radial sparkles announce the proposal.
        if (elapsed < 1500) {
          const progress = elapsed / 1500
          const radius = 30 + progress * 300
          ctx.beginPath(); ctx.strokeStyle = `rgba(255,224,177,${1-progress})`
          ctx.lineWidth = 2.5; ctx.shadowColor = '#ffd9a3'; ctx.shadowBlur = 18
          ctx.arc(640, 300, radius, 0, Math.PI * 2); ctx.stroke()
          for (let i=0;i<48;i++) {
            const angle = i * Math.PI * 2 / 48
            const r = radius * (.78 + (i % 4) * .055)
            ctx.beginPath(); ctx.fillStyle = `rgba(255,235,202,${1-progress})`
            ctx.arc(640 + Math.cos(angle)*r, 300 + Math.sin(angle)*r, 1.5, 0, Math.PI*2); ctx.fill()
          }
          ctx.shadowBlur = 0
        }
        // The ring gets its own bright halo so the action reads immediately.
        const ringPulse = 1 + .28 * Math.sin(now / 170)
        ctx.beginPath()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2
        ctx.shadowColor = '#ffffff'
        ctx.shadowBlur = 12
        ctx.arc(578, 510, 8 * ringPulse, 0, Math.PI * 2)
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
        setMessage('Two portraits meet in the sky. A little question follows…')
      } else if (current === 'proposal' && elapsed > 8500) {
        changeScene('portrait')
        setMessage('The story begins again beneath the stars.')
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
    const audio = getAudio()
    if (audio) void audio.resume()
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
    window.setTimeout(() => recorder.stop(), 25000)
    setMessage('Recording the complete drone-show sequence…')
  }

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next); soundEnabledRef.current = next
    if (next) { const audio = getAudio(); if (audio) void audio.resume() }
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
          <div className="stage-caption">{scene === 'heart' ? 'A HEART IN THE NIGHT SKY' : scene === 'proposal' ? 'TWO PORTRAITS · ONE QUESTION' : scene === 'forming' ? 'INDIVIDUAL DRONES FIND THEIR PLACES' : ready ? 'HER FACE, FORMED BY WHITE DRONE LIGHTS' : 'A SKY FULL OF POSSIBILITY'}</div>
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
          <p className="show-description">Her uploaded portrait and your own drone portrait appear together, then a circular burst reveals the proposal beneath the heart and fireworks.</p>
          <div className="show-actions"><button className="secondary-button sound-button" onClick={toggleSound}>{soundOn ? '♫ SOUND ON' : '♪ SOUND OFF'}</button><button className="secondary-button record-button" onClick={recordVideo} disabled={!ready || busy}>◉ {busy ? 'RECORDING…' : 'RECORD THE SHOW'}</button></div>
          {showPreview && videoUrl && <div className="video-card"><div className="video-title">YOUR SHOW · VIDEO PREVIEW</div><video src={videoUrl} controls playsInline/><button className="download-button" onClick={download}>↓ DOWNLOAD VIDEO</button></div>}
          <p className="status">{message}</p>
        </aside>
      </section>
      <footer className="sky-footer"><span>SKYSHOW — PERSONAL LIGHT ART</span><span>MADE ENTIRELY ON YOUR DEVICE ✦</span></footer>
    </main>
  )
}
export default App
