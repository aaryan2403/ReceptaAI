import { Sparkles } from 'lucide-react'
import { CalendarIcon, ArrowRightIcon } from './icons'
import { PUBLIC_EXPERIENCE_ENABLED, PUBLIC_EXPERIENCE_PATH } from '../lib/experience/paths'
import SplitText from './motion/SplitText'
import LiveCallVoice from './motion/LiveCallVoice'

export default function Hero({ onBook }: { onBook: () => void }) {
  return (
    <section className="hero heroNew" id="top">
      <div className="container heroNewInner">
        <div className="heroNewContent">
          <h1 className="heroNewEyebrow">
            AI RECEPTIONIST &amp; PHONE ANSWERING FOR CANADIAN BUSINESSES
          </h1>

          <SplitText tag="p" text="RECEPTA" className="heroNewTitle" splitType="chars" delay={45} duration={1.2} startDelay={0.1} />

          <p className="heroNewSubtitle">
            A clear first response. A captured next step.
          </p>

          <p className="heroNewDescription">
            Recepta answers your business calls 24/7, handles enquiries, captures appointment requests,
            and keeps useful details ready for your team’s follow-up. Built in Toronto, priced in CAD.
          </p>

          <div className="heroNewCtas">
            {PUBLIC_EXPERIENCE_ENABLED && <a className="btn btnPrimary btnLg heroTryAi" href={PUBLIC_EXPERIENCE_PATH}>
              <Sparkles size={18} aria-hidden="true" />
              Try Our AI — Free
            </a>}

            <button className={`btn ${PUBLIC_EXPERIENCE_ENABLED ? 'btnOutline' : 'btnPrimary'} btnLg`} type="button" onClick={onBook}>
              <CalendarIcon size={18} />
              Book a Demo
            </button>

            <a className="btn btnOutline btnLg" href="/pricing">
              See Pricing
              <ArrowRightIcon size={18} />
            </a>
          </div>

          <LiveCallVoice />

          <div className="heroNewProof">
            <span>24/7 call answering</span>
            <span className="heroProofDot" />
            <span>Appointment requests</span>
            <span className="heroProofDot" />
            <span>Clear follow-up</span>
          </div>
        </div>
      </div>
    </section>
  )
}
