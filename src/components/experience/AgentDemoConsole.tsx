import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { AudioLines, CircleCheck, Hand, Keyboard, LoaderCircle, Mic, MicOff, PhoneOff, Play, Send, TriangleAlert, X } from 'lucide-react'
import type { ExperienceAgent } from '../../lib/experience/types'
import type { ExperienceSession, Phase } from '../../lib/experience/session'
import { AgentIcon } from './agentIcons'
import Waveform from './Waveform'
import './AgentDemoConsole.css'

type Props = {
  agent: ExperienceAgent
  session: ExperienceSession | null
  startDisabledReason?: string | null
  testMode?: boolean
  // Must create and start the session synchronously inside the click handler: browsers only allow microphone
  // audio and speech playback to begin from a user gesture.
  onStart: () => void
  onClose: () => void
}

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Ready to start', preparing: 'Connecting', listening: 'Listening', thinking: 'Thinking',
  speaking: 'Speaking', ended: 'Demo ended', error: 'Could not continue',
}

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

export default function AgentDemoConsole(props: Props) {
  const { agent, onClose, testMode } = props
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
      <p className="xpEngineLine">
        <AudioLines size={14} aria-hidden="true" />
        Live AI voice (Google Gemini) · real-time conversation · nothing to download
      </p>
      {props.session ? <LiveConsole key={props.session.id} {...props} session={props.session} /> : <PreStart {...props} />}
    </div>
  )
}

// Shown only when a demo cannot start yet (daily limit); otherwise demos start on the first tap.
function PreStart({ startDisabledReason, onStart }: Props) {
  return (
    <div className="xpPreStart">
      <div className="xpNotice">
        <Mic size={16} aria-hidden="true" />
        <div>
          <strong>Talk to the agent like a real phone call.</strong>
          <p>Your browser will ask for microphone access. You can also type. The 60-second timer starts when the agent answers.</p>
        </div>
      </div>
      {startDisabledReason ? <p className="xpFormError">{startDisabledReason}</p> : null}
      <button type="button" className="btn btnPrimary xpStartButton" onClick={onStart} disabled={!!startDisabledReason}>
        <Play size={16} aria-hidden="true" /> Start demo
      </button>
    </div>
  )
}

function LiveConsole({ session, onStart, onClose, startDisabledReason, testMode }: Props & { session: ExperienceSession }) {
  const subscribe = useCallback((notify: () => void) => session.subscribe(() => notify()), [session])
  const getSnapshot = useCallback(() => session.state, [session])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const getAnalysers = useCallback(() => session.analysers, [session])
  const [draft, setDraft] = useState('')
  const transcriptRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const element = transcriptRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [state.transcript])

  const live = state.phase === 'listening' || state.phase === 'thinking' || state.phase === 'speaking'
  const loading = state.phase === 'preparing'
  const finished = state.phase === 'ended' || state.phase === 'error'
  const urgent = live && state.secondsLeft <= 10
  const canType = live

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

      {loading && (
        <p className="xpConnecting"><LoaderCircle size={14} className="xpSpin" aria-hidden="true" />Connecting to the agent… the timer starts when it answers.</p>
      )}

      <Waveform phase={state.phase} muted={state.muted || state.inputMode === 'text'} getAnalysers={getAnalysers} />

      <div className="xpTranscript" ref={transcriptRef} aria-live="polite" aria-label="Conversation transcript">
        {state.transcript.length === 0 && <p className="xpTranscriptEmpty">{loading ? 'The conversation will appear here.' : 'No conversation yet.'}</p>}
        {state.transcript.map(entry => (
          <div key={entry.id} className={`xpLine xpLine--${entry.role}${entry.pending ? ' xpLine--pending' : ''}`}>
            {entry.role !== 'system' && <span className="xpLineWho">{entry.role === 'agent' ? 'Agent' : 'You'}</span>}
            <p>{entry.text || (entry.pending ? '…' : '')}</p>
            {entry.action && (
              <span className="xpActionChip"><CircleCheck size={13} aria-hidden="true" />Demo action: {entry.action.label} · {entry.action.ref} (simulated, nothing real was booked or changed)</span>
            )}
          </div>
        ))}
      </div>

      {(state.startupMs !== null || state.replyLatencyMs !== null) && (
        <p className={`xpSpeed${testMode ? ' xpSpeed--admin' : ''}`} aria-label="Connection speed">
          {state.startupMs !== null && <>Connected in {seconds(state.startupMs)}</>}
          {state.replyLatencyMs !== null && <> · replies in about {seconds(state.replyLatencyMs)}</>}
        </p>
      )}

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
            {state.inputMode === 'voice' && (
              <button type="button" className={`btn btnOutline xpMicButton${state.muted ? ' xpMicButton--muted' : ''}`} onClick={() => session.toggleMute()} aria-pressed={state.muted}>
                {state.muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}{state.muted ? 'Unmute microphone' : 'Mute microphone'}
              </button>
            )}
            {state.phase === 'speaking' && (
              <button type="button" className="btn btnOutline" onClick={() => session.interrupt()}><Hand size={16} aria-hidden="true" />Interrupt</button>
            )}
            <button type="button" className="btn xpEndButton" onClick={() => session.end('user')}><PhoneOff size={16} aria-hidden="true" />End demo</button>
          </div>
        </>
      ) : (
        <div className="xpEnded">
          <p>
            {state.endReason === 'timeout' ? `Time's up. The ${state.sessionSeconds}-second demo has ended. The microphone and audio have been stopped.`
              : state.endReason === 'error' ? 'The demo could not continue. The microphone and audio have been released.'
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
