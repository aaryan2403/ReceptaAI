// "One call, start to finish": the product demonstration on the homepage.
// Desktop: the section pins and the scroll drives the call through four stages (GSAP ScrollTrigger),
// with the transcript (Aceternity Text Generate Effect) and the callback queue (Magic UI Animated List)
// playing as each stage is reached. Phones: no pinning; the stages advance on their own while the
// section is on screen, with a pause control. Reduced motion or no JavaScript: every stage is shown,
// fully drawn, in reading order.
import { useEffect, useRef, useState } from 'react'
import { Check, Mail, PhoneIncoming, Pause, Play } from 'lucide-react'
import { useGsapEffect } from './useGsapEffect'
import { TextGenerateEffect } from './TextGenerateEffect'
import { AnimatedList } from './AnimatedList'

type Mode = 'static' | 'pin' | 'auto'

const STEPS = [
  { title: 'The phone rings', body: 'Day or night, Recepta picks up on the first ring with your business name and greeting.' },
  { title: 'Recepta handles the call', body: 'It answers questions from your own information and keeps the caller on track.' },
  { title: 'The details are captured', body: 'Name, address, the job and how urgent it is are pulled out of the conversation.' },
  { title: 'Your team gets the next step', body: 'A clear summary lands in your dashboard and inbox, ready for a callback.' },
]

const TRANSCRIPT = [
  { who: 'Recepta', text: 'Thanks for calling Northside Plumbing, this is the after-hours line. How can I help?' },
  { who: 'Caller', text: 'My basement is flooding and I need someone tonight.' },
  { who: 'Recepta', text: 'I will flag this as urgent for the on-call plumber. Can I get your name and address?' },
]

const DETAILS = [
  { label: 'Caller', value: 'Dana Whitfield' },
  { label: 'Address', value: '42 Birchmount Rd, Scarborough' },
  { label: 'Job', value: 'Basement flooding, water still rising' },
  { label: 'Preferred time', value: 'Tonight, as soon as possible' },
]

const QUEUE = [
  { name: 'Marcus Lee', note: 'Quote for a water heater replacement', time: 'Yesterday' },
  { name: 'Priya Nair', note: 'Booked drain inspection, Thursday morning', time: '6:40 p.m.' },
  { name: 'Dana Whitfield', note: 'Urgent: basement flooding, call back tonight', time: '2:16 a.m.', fresh: true },
]

export default function CallStory() {
  const root = useRef<HTMLElement | null>(null)
  const [mode, setMode] = useState<Mode>('static')
  const [step, setStep] = useState(3)
  const [autoPlaying, setAutoPlaying] = useState(true)
  const autoRef = useRef(true)
  useEffect(() => { autoRef.current = autoPlaying }, [autoPlaying])

  useGsapEffect(({ gsap, EASE }) => {
    const mm = gsap.matchMedia()

    // 901px: at 900px and below the site's mobile CSS makes <body> the scroller, which pinning can't follow.
    mm.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', () => {
      setMode('pin')
      setStep(0)
      const scope = root.current!
      const scenes = gsap.utils.toArray<HTMLElement>('[data-scene]', scope)
      const fills = gsap.utils.toArray<HTMLElement>('.callDetailValue', scope)

      gsap.set(scenes.slice(1), { autoAlpha: 0, y: 24 })
      gsap.set(fills, { clipPath: 'inset(0 100% 0 0)' })
      gsap.set('.callRail i', { scaleY: 0 })

      // Each stage holds on screen for a stretch of scrolling, then hands over to the next.
      const stepAt = (time: number) => (time < 0.6 ? 0 : time < 1.75 ? 1 : time < 2.95 ? 2 : 3)
      const tl = gsap.timeline({
        defaults: { ease: EASE.inOut },
        scrollTrigger: {
          trigger: scope.querySelector('.callStoryStage'),
          start: 'center center',
          end: '+=2800',
          pin: true,
          scrub: 0.6,
          onUpdate: () => setStep(stepAt(tl.time())),
        },
      })

      tl.addLabel('ring', 0)
        .to('.callRail i', { scaleY: 1, duration: 3.5, ease: 'none' }, 0)
        .to(scenes[0], { autoAlpha: 0, y: -24, scale: 0.97, duration: 0.45 }, 0.2)
        .to(scenes[1], { autoAlpha: 1, y: 0, duration: 0.45 }, 0.4)
        .addLabel('talk', 1.05)
        .to(scenes[1], { autoAlpha: 0, y: -24, duration: 0.45 }, 1.35)
        .to(scenes[2], { autoAlpha: 1, y: 0, duration: 0.45 }, 1.55)
        .to(fills, { clipPath: 'inset(0 0% 0 0)', duration: 0.3, stagger: 0.08, ease: EASE.out }, 1.75)
        .addLabel('details', 2.3)
        .to(scenes[2], { autoAlpha: 0, y: -24, duration: 0.45 }, 2.55)
        .to(scenes[3], { autoAlpha: 1, y: 0, duration: 0.45 }, 2.75)
        .addLabel('handoff', 3.5)

      return () => { setMode('static'); setStep(3) }
    })

    mm.add('(max-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
      setMode('auto')
      setStep(0)
      let current = 0
      let timer: number | undefined
      const advance = () => {
        if (!autoRef.current) return
        current = (current + 1) % STEPS.length
        setStep(current)
      }
      // IntersectionObserver works whichever element is scrolling.
      const io = new IntersectionObserver(([entry]) => {
        window.clearInterval(timer)
        if (entry.isIntersecting) timer = window.setInterval(advance, 3400)
      }, { threshold: 0.35 })
      io.observe(root.current!.querySelector('.callDevice')!)
      return () => { io.disconnect(); window.clearInterval(timer); setMode('static'); setStep(3) }
    })

    return () => mm.revert()
  }, root)

  const showAll = mode === 'static'
  const sceneState = (i: number) => (showAll || mode === 'pin' ? undefined : step === i ? 'active' : 'idle')

  return (
    <section className="callStory" id="how-it-works" ref={root} data-mode={mode} aria-labelledby="call-story-title">
      <div className="container">
        <div className="callStoryIntro">
          <h2 className="callStoryTitle" id="call-story-title">One call, from the first ring to your follow-up.</h2>
          <p className="callStoryLede">Here is what happens when a customer calls your business at 2 a.m.</p>
        </div>

        <div className="callStoryStage">
          <div className="callStorySteps">
            <span className="callRail" aria-hidden="true"><i /></span>
            <ol>
              {STEPS.map((s, i) => (
                <li key={s.title} data-active={showAll || i === step ? 'true' : 'false'} aria-current={!showAll && i === step ? 'step' : undefined}>
                  <span className="callStepNum" aria-hidden="true">{i + 1}</span>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            {mode === 'auto' && (
              <button type="button" className="callStoryToggle" onClick={() => setAutoPlaying(p => !p)} aria-pressed={!autoPlaying}>
                {autoPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                {autoPlaying ? 'Pause' : 'Play'}
              </button>
            )}
          </div>

          <div className="callDevice">
            <div className="callDeviceBar" aria-hidden="true">
              <span>Northside Plumbing</span>
              <span>{mode === 'auto' ? `${step + 1} of ${STEPS.length}: ${STEPS[step].title}` : 'Recepta dashboard'}</span>
            </div>
            <div className="callScenes">
              <div className="callScene callSceneRing" data-scene="0" data-state={sceneState(0)}>
                <div className="callRing" aria-hidden="true"><span /><span /><span /><PhoneIncoming size={26} /></div>
                <p className="callRingLabel">Incoming call</p>
                <p className="callRingNumber">(416) 555-0142</p>
                <p className="callRingMeta">Answered by Recepta after 1 ring</p>
              </div>

              <div className="callScene callSceneTalk" data-scene="1" data-state={sceneState(1)}>
                <p className="callSceneHead"><span className="callLiveDot" aria-hidden="true" />On the call, 0:42</p>
                {TRANSCRIPT.map((line, i) => (
                  <div key={i} className="callBubble" data-who={line.who === 'Recepta' ? 'recepta' : 'caller'}>
                    <span className="callBubbleWho">{line.who}</span>
                    <TextGenerateEffect words={line.text} play={showAll || step >= 1} wordDelay={0.05 + i * 0.01} duration={0.4} />
                  </div>
                ))}
              </div>

              <div className="callScene callSceneDetails" data-scene="2" data-state={sceneState(2)}>
                <p className="callSceneHead">Captured from the call <span className="callUrgent">Urgent</span></p>
                <dl className="callDetails">
                  {DETAILS.map(d => (
                    <div key={d.label}>
                      <dt>{d.label}</dt>
                      <dd className="callDetailValue">{d.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="callScene callSceneQueue" data-scene="3" data-state={sceneState(3)}>
                <p className="callSceneHead">Callback queue</p>
                <AnimatedList key={mode} startFull={showAll} play={showAll || step >= 3} delay={700} className="callQueue">
                  {QUEUE.map(item => (
                    <div key={item.name} className="callQueueRow" data-fresh={item.fresh ? 'true' : undefined}>
                      <div>
                        <strong>{item.name}</strong>
                        <span>{item.note}</span>
                      </div>
                      <time>{item.time}</time>
                    </div>
                  ))}
                </AnimatedList>
                <p className="callEmailed"><Mail size={14} aria-hidden="true" />Summary emailed to the owner <Check size={14} aria-hidden="true" /></p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
