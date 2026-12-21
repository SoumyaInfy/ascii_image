import { useMemo, useState } from 'react'
import './App.css'

type Chapter = { id: string; number: string; title: string; subtitle: string; quote: string; place: string }
const chapters: Chapter[] = [
  { id: 'train', number: '01', title: 'The Last Train', subtitle: 'Somewhere between here and the horizon.', quote: 'There are journeys that take us somewhere. And journeys that simply let us breathe.', place: 'A train beyond midnight' },
  { id: 'tide', number: '02', title: 'The Place Between Tides', subtitle: 'Where the sea keeps what the world lets go.', quote: 'The ocean never asks the waves to stay. It lets them return in their own time.', place: 'A quiet shore under the moon' },
  { id: 'town', number: '03', title: 'The Little Town of Yesterday', subtitle: 'A thousand warm windows. Not one in a hurry.', quote: 'Maybe the smallest moments are the ones that find a way to stay with us.', place: 'A town that glows after rain' },
  { id: 'stars', number: '04', title: 'Things the Stars Remember', subtitle: 'Somewhere, the night is holding a little light for you.', quote: 'Not everything beautiful has to last forever to have mattered.', place: 'A sky full of quiet wonder' },
]
const starNotes = [
  'A kindness you almost forgot can still change someone’s day.',
  'Some sunsets feel like the world is saying, take your time.',
  'There is a kind of magic in ordinary Tuesdays.',
  'Even faraway lights make the darkness feel less empty.',
  'You are allowed to begin again, as many times as you need.',
  'A quiet moment can be a whole little universe.',
]
function App() {
  const [chapterIndex, setChapterIndex] = useState(-1)
  const [openedStars, setOpenedStars] = useState<number[]>([])
  const [showBottle, setShowBottle] = useState(false)
  const [soundOn, setSoundOn] = useState(false)
  const chapter = chapters[Math.max(0, chapterIndex)]
  const stars = useMemo(() => Array.from({ length: 42 }, (_, i) => ({ left: (i * 37 + 11) % 97, top: (i * 61 + 7) % 76, delay: (i % 9) * -0.7, size: i % 7 === 0 ? 3 : 1.5 })), [])
  const begin = () => { setShowBottle(false); setChapterIndex(0) }
  const next = () => { setShowBottle(false); setChapterIndex(current => Math.min(chapters.length - 1, current + 1)) }
  const previous = () => { setShowBottle(false); setChapterIndex(current => Math.max(0, current - 1)) }
  const toggleStar = (index: number) => setOpenedStars(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index])
  const playTone = () => {
    if (!soundOn) return
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextClass) return
      const context = new AudioContextClass()
      const notes = [261.63, 329.63, 392, 523.25]
      notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = 'sine'; oscillator.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.16)
        gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + index * 0.16 + 0.08)
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.16 + 1.2)
        oscillator.connect(gain); gain.connect(context.destination)
        oscillator.start(context.currentTime + index * 0.16); oscillator.stop(context.currentTime + index * 0.16 + 1.25)
      })
      window.setTimeout(() => context.close(), 2200)
    } catch { /* Audio is an optional enhancement. */ }
  }
  const sceneClass = chapterIndex < 0 ? 'intro' : chapter.id
  return (
    <main className={`experience scene-${sceneClass}`}>
      <div className="grain" />
      <div className="scene-glow" />
      <div className="starscape" aria-hidden="true">{stars.map((star, i) => <span key={i} className="star" style={{ left: `${star.left}%`, top: `${star.top}%`, animationDelay: `${star.delay}s`, width: star.size, height: star.size }} />)}</div>
      <header className="topbar">
        <a className="wordmark" href="#" onClick={e => { e.preventDefault(); setChapterIndex(-1) }}>AFTERGLOW<span> / A SMALL FICTION</span></a>
        <div className="top-actions">
          <button className={soundOn ? 'sound-button active' : 'sound-button'} onClick={() => setSoundOn(value => !value)} aria-label="Toggle gentle sound">♫ <span>{soundOn ? 'CHIME ON' : 'CHIME OFF'}</span></button>
          <span className="chapter-counter">{chapterIndex < 0 ? 'AN UNHURRIED JOURNEY' : `CHAPTER 0${chapterIndex + 1} / 04`}</span>
        </div>
      </header>

      {chapterIndex < 0 ? (
        <section className="intro-screen">
          <p className="overline"><span /> AN INTERACTIVE SHORT STORY</p>
          <h1>Some moments<br />never happened.<br /><em>Yet somehow,</em><br /><em>they feel like memories.</em></h1>
          <p className="intro-copy">A little journey through places that exist only in the in-between.<br />No destination. No hurry. Just follow the light.</p>
          <button type="button" className="begin-button" onClick={begin}>BEGIN THE JOURNEY <span>↗</span></button>
          <div className="intro-horizon"><div className="distant-mountains" /><div className="rail-line" /></div>
          <p className="bottom-note">BEST EXPERIENCED SLOWLY <span>✳</span></p>
        </section>
      ) : (
        <section className={`chapter-screen chapter-${chapter.id}`}>
          <div className="chapter-heading">
            <p className="overline"><span /> CHAPTER {chapter.number} <b>—</b> {chapter.place.toUpperCase()}</p>
            <h1>{chapter.title}</h1>
            <p className="chapter-subtitle">{chapter.subtitle}</p>
          </div>

          <div className="scene-art" aria-label={chapter.place}>
            {chapter.id === 'train' && <div className="train-window"><div className="window-sky"><div className="moon" /><div className="far-hills" /><div className="near-hills" /><div className="passing-lights">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div></div><div className="window-frame" /><div className="window-reflection" /></div>}
            {chapter.id === 'tide' && <><div className="tide-moon" /><div className="sea-horizon" /><div className="ocean"><i /><i /><i /><i /><i /></div><button className="message-bottle" onClick={() => setShowBottle(value => !value)} aria-label="Discover a message bottle">✧</button>{showBottle && <div className="bottle-note">“The tide always finds its way back to the shore. In its own time.”</div>}</>}
            {chapter.id === 'town' && <div className="townscape"><div className="town-moon" />{Array.from({ length: 7 }, (_, i) => <div className={`house house-${i + 1}`} key={i}><span /><span /><span /></div>)}<div className="wet-street" /><div className="street-glow" /></div>}
            {chapter.id === 'stars' && <div className="constellation-scene"><div className="horizon-glow" />{starNotes.map((note, i) => <button key={i} className={`constellation-star star-${i + 1} ${openedStars.includes(i) ? 'revealed' : ''}`} onClick={() => toggleStar(i)} aria-label={`Reveal star thought ${i + 1}`}>✦{openedStars.includes(i) && <span>{note}</span>}</button>)}<div className="star-instruction">TOUCH A STAR, KEEP A THOUGHT</div></div>}
          </div>

          <blockquote className="chapter-quote">“{chapter.quote}”</blockquote>
          <div className="chapter-controls">
            <button className="text-button" onClick={previous} disabled={chapterIndex === 0}>← PREVIOUS</button>
            <div className="chapter-dots">{chapters.map((item, i) => <button key={item.id} onClick={() => { setChapterIndex(i); setShowBottle(false) }} className={i === chapterIndex ? 'selected' : ''} aria-label={`Go to chapter ${i + 1}`} />)}</div>
            {chapterIndex < chapters.length - 1 ? <button className="next-button" onClick={next}>CONTINUE <span>→</span></button> : <button className="next-button" onClick={() => setChapterIndex(-1)}>RETURN TO THE BEGINNING <span>↗</span></button>}
          </div>
          {chapterIndex === 3 && <p className="closing-line">Thank you for wandering through this little world.</p>}
        </section>
      )}
      <footer className="site-footer"><span>AFTERGLOW — A FICTIONAL JOURNEY</span><span>MADE OF QUIET THINGS <i>✳</i></span></footer>
    </main>
  )
}
export default App
