import type { ArticleMeta } from './types'

export const meta: ArticleMeta = {
  slug: 'what-is-an-ai-receptionist',
  title: 'What is an AI receptionist? A plain-English guide for business owners',
  seoTitle: 'What Is an AI Receptionist? A Plain-English Guide | Recepta',
  description: 'What an AI receptionist is, how it answers calls, what it can and can’t do, and how to tell whether your business is a good fit. Written for Canadian owners.',
  excerpt: 'How AI receptionists answer calls, what they do well, where they fall short, and how to decide whether one fits your business.',
  category: 'Guides',
  published: '2026-12-09',
  updated: '2026-12-09',
  readingMinutes: 7,
  related: ['ai-receptionist-vs-traditional-receptionist', 'ai-receptionist-cost-canada', 'how-ai-appointment-booking-works'],
  relatedIndustries: ['home-services', 'small-business'],
}

export default function Body() {
  return <>
    <p>An <strong>AI receptionist</strong> is software that answers your business phone calls using a conversational voice. Instead of a menu (“press 1 for sales”) or a voicemail box, the caller talks normally, and the AI responds, asks questions and records what it learned.</p>
    <p>That sounds simple, but the details matter. This guide explains how AI receptionists work, what they’re good at, where they fall short and how to decide whether one belongs in your business.</p>

    <h2>How an AI receptionist works</h2>
    <p>Most AI receptionists combine a few pieces of technology:</p>
    <ol>
      <li><strong>Telephony.</strong> A phone number receives the call. You can use a dedicated number or forward your existing business line to it, depending on your carrier.</li>
      <li><strong>Speech recognition.</strong> The caller’s speech is converted to text in real time.</li>
      <li><strong>A language model.</strong> An AI model decides what to say next, guided by instructions and information about your business — your services, hours, service areas and approved answers.</li>
      <li><strong>Speech synthesis.</strong> The reply is spoken back in a natural-sounding voice.</li>
      <li><strong>Records and notifications.</strong> After the call, details such as the caller’s number, a summary and any requested appointment are saved and sent to the business.</li>
    </ol>
    <p>The quality of an AI receptionist depends heavily on the second-last ingredient you can’t see: the <em>configuration</em>. A receptionist with clear, accurate business information and well-written instructions behaves very differently from one set up in five minutes.</p>

    <h2>What an AI receptionist does well</h2>
    <ul>
      <li><strong>Answering when you can’t.</strong> It can answer around the clock, or only after hours, so callers get a response instead of voicemail.</li>
      <li><strong>Repetitive questions.</strong> Opening hours, service areas, “do you offer…?” and basic policies are answered the same way every time.</li>
      <li><strong>Structured intake.</strong> It can ask for the details your team needs — name, number, address, what the problem is — and record them consistently.</li>
      <li><strong>Several callers at once.</strong> Unlike one person on one line, an AI receptionist can typically handle simultaneous calls, subject to the provider’s limits and your plan.</li>
      <li><strong>Records.</strong> Every call can produce a summary, which is easier to act on than a voicemail.</li>
    </ul>

    <h2>Where AI receptionists fall short</h2>
    <p>It’s worth being honest about limitations, because they affect how you should use the technology:</p>
    <ul>
      <li><strong>They can make mistakes.</strong> AI replies and summaries can be incomplete or wrong. Important details should be reviewed by a person before you act on them.</li>
      <li><strong>They only know what you tell them.</strong> If your prices change and the configuration doesn’t, callers hear outdated information.</li>
      <li><strong>Complex or sensitive conversations need people.</strong> Negotiating a large project, handling a complaint or giving professional advice are jobs for your team.</li>
      <li><strong>They are not emergency services.</strong> An AI receptionist can follow your instructions for urgent calls — such as transferring to an on-call number — but it can’t replace 911.</li>
    </ul>

    <h2>AI receptionist vs. answering service vs. voicemail</h2>
    <p>A <strong>voicemail</strong> records a message and nothing else. A traditional <strong>answering service</strong> uses people to take messages, often from a script. An <strong>AI receptionist</strong> sits between them: it holds a real conversation and gathers structured details like a person would, but runs as software. We compare them in more depth in <a href="/blog/ai-receptionist-vs-traditional-receptionist">AI receptionist vs. traditional receptionist</a>.</p>

    <h2>Is an AI receptionist a good fit for your business?</h2>
    <p>You’re likely to benefit if several of these are true:</p>
    <ul>
      <li>You regularly miss calls because you’re working, driving or with a customer.</li>
      <li>Many calls are routine questions or new enquiries.</li>
      <li>You get calls outside business hours.</li>
      <li>You want consistent records of who called and why.</li>
    </ul>
    <p>It may be less useful if most of your calls need a specialist from the first sentence, or if call volume is so low that you can comfortably answer every one yourself.</p>

    <h2>Questions to ask before choosing one</h2>
    <ul>
      <li>Who configures the receptionist — you, or the provider? Can you review it before going live?</li>
      <li>What does it cost <em>in total</em> each month, including minutes and extras?</li>
      <li>What happens when you exceed your minutes?</li>
      <li>Where is call data processed, and how long is it kept?</li>
      <li>Can it transfer calls to your team, and what happens if no one answers?</li>
      <li>Does it book appointments directly, or capture requests for you to confirm?</li>
    </ul>

    <h2>How Recepta approaches it</h2>
    <p>Recepta is a managed AI receptionist built in Toronto for Canadian service businesses. We configure the receptionist around your business, test it with you and support it after launch. <a href="/our-product">Recepta Standard</a> answers calls and captures enquiries; Recepta Pro adds appointment request intake, where your team confirms each appointment. Pricing is in Canadian dollars — see <a href="/pricing">plans and pricing</a> for the full breakdown.</p>
  </>
}
