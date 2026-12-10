# Recepta motion system

Branch: `preview/premium-motion`. Marketing site only. No changes to the Gemini Live engine, audio
pipeline, billing, database, Netlify functions or dashboard pages.

## What moves, and why

| Where | What | Built with |
| --- | --- | --- |
| Hero wordmark | The letters of RECEPTA rise out of a mask once, on load | React Bits `SplitText` (GSAP SplitText) |
| Hero, under the buttons | A live example call: two voices taking turns as a scrolling recording trace (caller ivory, Recepta green), with the transcript writing itself in step. Pause button; stops when off screen | Original canvas component (`LiveCallVoice`) |
| "One call, from the first ring to your follow-up" | Desktop: the section pins and scrolling walks one call through four stages (ring, conversation, captured details, callback queue). Phones: stages advance on their own while on screen, with a pause button | GSAP ScrollTrigger, Aceternity `TextGenerateEffect`, Magic UI `AnimatedList` |
| Industries panel | The highlight slides between industry chips; the panel content cross-fades. Auto-rotation stops once the visitor interacts | Motion Primitives `AnimatedBackground` and `TransitionPanel` |
| Product capabilities | Tilting cards replaced with a quiet ruled list; the icon fills on hover | CSS |
| Buttons | Press-in on click, brighter primary on hover, clear focus ring | CSS |
| Page to page | Cross-fade between marketing pages with the header held in place | CSS View Transitions (no JS; ignored by browsers without support) |

Removed: the blurred colour blobs behind the homepage, the hero glow, and the 3D tilt on every card.

## Accessibility and performance

- `prefers-reduced-motion: reduce` → no wordmark animation, a still snapshot of the whole call,
  every story stage shown in order, no auto-rotation, no page transitions.
- Without JavaScript (and for crawlers) every stage and all copy is in the prerendered HTML.
- Anything that moves on its own for more than five seconds has a pause control (WCAG 2.2.2).
- GSAP (~49 KB gzip) and Motion's animation features (~39 KB gzip) load after the page is visible.
  The homepage's first JavaScript download grows by about 23 KB gzip versus `main`.
- The live call canvas caps device pixel ratio at 2 and stops drawing when off screen or in a background tab.
- Pinning only runs above 900px wide: at 900px and below, existing mobile CSS makes `<body>` the
  scroll container, so phones use the IntersectionObserver version instead.

## Licences (all free for commercial use)

| Source | Licence | Notes |
| --- | --- | --- |
| GSAP 3 incl. ScrollTrigger, SplitText (`gsap`) | GSAP Standard "No Charge" License | Free for commercial use since Webflow made all of GSAP free (2025). Not allowed: building a visual no-code animation tool that competes with Webflow. |
| Motion (`motion`) | MIT | |
| React Bits | MIT + Commons Clause | Free in commercial products; the components themselves may not be resold. |
| Magic UI | MIT | |
| Motion Primitives | MIT | |
| Aceternity UI (free components only) | Aceternity licence | Free components may be used in unlimited end products. No Aceternity Pro components are used. |

Each adapted file in `src/components/motion/` names its source at the top.

## MCP and component registries

- `.mcp.json` (Claude Code; Cursor and VS Code use the same command) registers:
  - `shadcn` — the official shadcn MCP server. It reads every registry in `components.json`, so it
    covers React Bits, Magic UI, Aceternity UI and Motion Primitives.
  - `magicui` — the official Magic UI MCP server (`@magicuidesign/mcp`).
- `components.json` registries: `@react-bits`, `@magicui`, `@aceternity`, `@motion-primitives`.
  Example: `npx shadcn@latest add @magicui/animated-list`.
- GSAP has no official MCP server. GSAP publishes official AI agent skills (`greensock/gsap-skills`)
  if you want an assistant to follow GSAP's own guidance.
