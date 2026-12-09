import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { CircleCheck, Cpu, Download, Hand, Keyboard, LoaderCircle, Mic, MicOff, PhoneOff, Play, Send, TriangleAlert, X } from 'lucide-react'
import type { ExperienceAgent } from '../../lib/experience/types'
import type { EnginePlan } from '../../lib/experience/capabilities'
import type { ExperienceSession, Phase } from '../../lib/experience/session'
import { AgentIcon } from './agentIcons'
import Waveform from './Waveform'
import './AgentDemoConsole.css'

type Props = {
  agent: ExperienceAgent
  plan: EnginePlan
  sessionSeconds: number
  session: ExperienceSession | null
  modelCached: boolean | null
  startDisabledReason?: string | null
  testMode?: boolean
  // Must create and start the session synchronously inside the click handler: browsers only allow microphone
  // audio and speech playback to begin from a user gesture.
  onStart: () => void
  onClose: () => void
}

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Ready to start', preparing: 'Getting ready', loading: 'Loading AI', listening: 'Listening', thinking: 'Thinking',
  speaking: 'Speaking', ended: 'Demo ended', error: 'Could not continue',
}

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const engineSummary = (plan: EnginePlan) => {
  if (plan.mode === 'scripted') return 'Scripted preview: pre-written example lines, not live AI'
  const where = plan.mode === 'webgpu' ? 'On-device AI (graphics chip)' : 'On-device AI (processor, slower)'
  const ears = plan.stt === 'browser' ? 'browser speech recognition' : plan.stt === 'whisper' ? 'Whisper speech recognition on this device' : 'typed input'
  const voice = plan.tts === 'kokoro' ? 'natural neural voice' : plan.tts === 'browser' ? 'your browser\'s voice' : 'text replies'
  return `${where} · ${plan.modelLabel} · ${ears} · ${voice}`
}

export default function AgentDemoConsole(props: Props) {
  const { agent, plan, onClose, testMode } = props
  return (
    <div className="xpConsole" role="dialog" aria-modal="true" aria-label={`${agent.name} live demo`}>
      <div className="xpConsoleHeader">
        <div className="xpConsoleIdentity">
          <span className="xpAgentIcon"><AgentIcon icon={agent.icon} /></span>
          <div>
            <p className="xpConsoleIndustry">{agent.industry}{testMode ? ' · Admin test (not counted in usage)' : ''}</p>
            <h2>{agent.name}</h2>
          </div>
        </div>
        <button type="button" className="xpIconButton" onClick={onClose} aria-label="Close demo"><X size={18} /></button>
      </div>
      <p className={`xpEngineLine${plan.mode === 'scripted' ? ' xpEngineLine--scripted' : ''}`}>
        {plan.mode === 'scripted' ? <TriangleAlert size={14} aria-hidden="true" /> : <Cpu size={14} aria-hidden="true" />}
        {engineSummary(plan)}
      </p>
      {props.session ? <LiveConsole key={props.session.id} {...props} session={props.session} /> : <PreStart {...props} />}
    </div>
  )
}

function PreStart({ plan, sessionSeconds, modelCached, startDisabledReason, onStart }: Props) {
  const needsDownload = plan.downloadMB > 0 && modelCached !== true
  return (
    <div className="xpPreStart">
      {plan.mode === 'scripted' ? (
        <div className="xpNotice xpNotice--warning">
          <TriangleAlert size={16} aria-hidden="true" />
          <div>
            <strong>This device cannot run the on-device AI model.</strong>
            <p>You can watch a clearly labelled scripted preview instead. It shows example lines only. It does not understand speech or typing and is not the real AI.</p>
            {plan.reasons.map(reason => <p key={reason}>{reason}</p>)}
          </div>
        </div>
      ) : (
        <div className="xpNotice">
          <Download size={16} aria-hidden="true" />
          <div>
            {needsDownload ? (
              <>
                <strong>One-time download: about {plan.downloadMB} MB</strong>
                <p>The AI runs entirely in your browser, so it downloads once and is then kept on this device for future demos and every other agent. A Wi-Fi connection is recommended.</p>
              </>
            ) : <strong>The AI model is already on this device. Startup takes a few seconds.</strong>}
            <p>Your {sessionSeconds}-second timer starts only once the agent is ready to talk, not while it loads.</p>
            {plan.stt !== 'text' && <p>Your browser will ask for microphone access. You can also type instead.</p>}
            {plan.stt === 'browser' && <p>Speech recognition is provided by your browser. Some browsers, including Chrome, send microphone audio to their own speech service to turn it into text.</p>}
            {plan.reasons.map(reason => <p key={reason}>{reason}</p>)}
          </div>
        </div>
      )}
      {startDisabledReason ? <p className="xpFormError">{startDisabledReason}</p> : null}
      <button type="button" className="btn btnPrimary xpStartButton" onClick={onStart} disabled={!!startDisabledReason}>
        <Play size={16} aria-hidden="true" /> {plan.mode === 'scripted' ? 'Watch scripted preview' : needsDownload ? 'Download and start demo' : 'Start demo'}
      </button>
    </div>
  )
}

function LiveConsole({ session, plan, onStart, onClose, startDisabledReason }: Props & { session: ExperienceSession }) {
  const subscribe = useCallback((notify: () => void) => session.subscribe(() => notify()), [session])
  const getSnapshot = useCallback(() => session.state, [session])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const getAnalysers = useCallback(() => session.analysers, [session])
  const [draft, setDraft] = useState('')
  const transcriptRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const element = transcriptRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [state.transcript, state.interim])

  const live = state.phase === 'listening' || state.phase === 'thinking' || state.phase === 'speaking'
  const loading = state.phase === 'preparing' || state.phase === 'loading'
  const finished = state.phase === 'ended' || state.phase === 'error'
  const urgent = live && state.secondsLeft <= 10
  const canType = live && plan.mode !== 'scripted'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!draft.trim() || !canType) return
    session.sendText(draft)
    setDraft('')
  }

  return (
    <div className="xpLive">
      <div className="xpStatusRow">
        <div className="xpIndicators" aria-live="polite">
          {(['listening', 'thinking', 'speaking'] as const).map(phase => (
            <span key={phase} className={`xpIndicator${state.phase === phase ? ' xpIndicator--active' : ''}`}>
              <i aria-hidden="true" />{PHASE_LABEL[phase]}
            </span>
          ))}
          {!live && <span className="xpIndicator xpIndicator--active xpIndicator--plain">{PHASE_LABEL[state.phase]}</span>}
        </div>
        <div className={`xpCountdown${urgent ? ' xpCountdown--urgent' : ''}${live ? '' : ' xpCountdown--idle'}`} role="timer" aria-label={`${state.secondsLeft} seconds left`}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15.5" className="xpCountdownTrack" />
            <circle cx="18" cy="18" r="15.5" className="xpCountdownValue" strokeDasharray={`${(state.secondsLeft / Math.max(1, state.sessionSeconds)) * 97.4} 97.4`} />
          </svg>
          <span>{formatClock(state.secondsLeft)}</span>
        </div>
      </div>

      {loading && state.progress && (
        <div className="xpProgress">
          <div className="xpProgressLabel"><LoaderCircle size={14} className="xpSpin" aria-hidden="true" />{state.progress.label}<span>{Math.round(state.progress.fraction * 100)}%</span></div>
          <div className="xpProgressBar"><span style={{ width: `${Math.max(2, state.progress.fraction * 100)}%` }} /></div>
          <p>The timer has not started yet. It begins when the agent is ready.</p>
        </div>
      )}

      <Waveform phase={state.phase} muted={state.muted || state.inputMode === 'text'} getAnalysers={getAnalysers} />

      <div className="xpTranscript" ref={transcriptRef} aria-live="polite" aria-label="Conversation transcript">
        {state.transcript.length === 0 && !state.interim && <p className="xpTranscriptEmpty">{loading ? 'The conversation will appear here.' : 'No conversation yet.'}</p>}
        {state.transcript.map(entry => (
          <div key={entry.id} className={`xpLine xpLine--${entry.role}${entry.pending ? ' xpLine--pending' : ''}`}>
            {entry.role !== 'system' && <span className="xpLineWho">{entry.role === 'agent' ? 'Agent' : 'You'}</span>}
            <p>{entry.text || (entry.pending ? '…' : '')}</p>
            {entry.action && (
              <span className="xpActionChip"><CircleCheck size={13} aria-hidden="true" />Demo action: {entry.action.label} · {entry.action.ref} (simulated, nothing real was booked or changed)</span>
            )}
          </div>
        ))}
        {state.interim && <div className="xpLine xpLine--caller xpLine--pending"><span className="xpLineWho">You</span><p>{state.interim}</p></div>}
      </div>

      {state.notice && <p className="xpNotice xpNotice--inline"><TriangleAlert size={14} aria-hidden="true" />{state.notice}</p>}
      {state.error && <p className="xpFormError" role="alert">{state.error}</p>}

      {!finished ? (
        <>
          {canType && (
            <form className="xpTextInput" onSubmit={submit}>
              <Keyboard size={16} aria-hidden="true" />
              <input value={draft} onChange={event => setDraft(event.target.value)} placeholder={state.inputMode === 'voice' ? 'Speak, or type a message' : 'Type your message to the agent'} aria-label="Message to the agent" maxLength={300} />
              <button type="submit" className="xpIconButton" aria-label="Send message" disabled={!draft.trim()}><Send size={16} /></button>
            </form>
          )}
          <div className="xpControls">
            {state.inputMode === 'voice' && plan.mode !== 'scripted' && (
              <button type="button" className={`btn btnOutline xpMicButton${state.muted ? ' xpMicButton--muted' : ''}`} onClick={() => session.toggleMute()} aria-pressed={state.muted}>
                {state.muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}{state.muted ? 'Unmute microphone' : 'Mute microphone'}
              </button>
            )}
            {(state.phase === 'speaking' || state.phase === 'thinking') && plan.mode !== 'scripted' && (
              <button type="button" className="btn btnOutline" onClick={() => session.interrupt()}><Hand size={16} aria-hidden="true" />Interrupt</button>
            )}
            <button type="button" className="btn xpEndButton" onClick={() => session.end('user')}><PhoneOff size={16} aria-hidden="true" />End demo</button>
          </div>
        </>
      ) : (
        <div className="xpEnded">
          <p>
            {state.endReason === 'timeout' ? `Time's up. The ${state.sessionSeconds}-second demo has ended. The microphone and audio have been stopped.`
              : state.endReason === 'error' ? 'The demo stopped. The microphone and audio have been released.'
                : 'Demo ended. The microphone and audio have been stopped.'}
            {state.actionsCompleted > 0 ? ` ${state.actionsCompleted} simulated action${state.actionsCompleted === 1 ? '' : 's'} completed.` : ''}
          </p>
          {startDisabledReason && <p className="xpFormError">{startDisabledReason}</p>}
          <div className="xpControls">
            <button type="button" className="btn btnPrimary" onClick={onStart} disabled={!!startDisabledReason}><Play size={16} aria-hidden="true" />Start again</button>
            <button type="button" className="btn btnOutline" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}
