# Recepta product film

The 20-second film in the homepage hero, made with [Remotion](https://www.remotion.dev),
Three.js / React Three Fiber (the 3D phones, studio lighting, reflections and shadows) and GSAP
(title choreography, seeked frame by frame). It is a separate project: the website build never
installs or runs anything in this folder.

## Story (30 fps, 600 frames, loops black to black)

| Time | Scene |
| --- | --- |
| 0:00 | 2:14 a.m. The business line rings: "A customer needs help." |
| 0:03 | No one picks up. Missed call. |
| 0:04 | Recepta answers. A green wipe takes over the screen. |
| 0:05 | The conversation, with a 3D voice halo around the phone and a live transcript. |
| 0:09 | Name, number, address and issue are captured and marked as an emergency. |
| 0:12 | The 10:30 p.m. slot fills in: appointment booked, confirmation texted. |
| 0:15 | The owner's phone lights up on the nightstand with the booking. |
| 0:17.6 | The set falls dark: RECEPTA brand reveal and recepta.ca. |

Timings live in `src/timeline.ts`; the camera path is the `KEYS` list in `src/three/Scene.tsx`.

## Commands

```bash
npm install
npm run dev                     # Remotion Studio, to preview and tweak
npm run render                  # both cuts into out/, then web encodes into ../public/media
```

`npm run render` renders `ReceptaAd` (1920x1080) and `ReceptaAdVertical` (1080x1350), then
`scripts/encode-web.sh` makes the files the site uses: muted H.264 MP4s with fast start and WebP
posters. Change the file names in `src/components/HeroFilm.tsx` if you need visitors to get a new
version straight away (the files are cached for a week).

On a machine without a GPU, add `--gl=swangle`. To use an installed Chrome instead of Remotion's
download, add `--browser-executable=/path/to/chrome`.

## Agent skills

Remotion's official agent skills are installed in `.agents/skills` (linked for Claude Code in
`.claude/skills`). Update them with `npx skills update`.

## Licences

- Remotion: free for individuals and companies with up to 3 people. A larger Recepta needs a
  Remotion company licence (https://www.remotion.dev/license).
- Three.js, React Three Fiber, drei: MIT. GSAP: free Standard License (commercial use allowed).
- Inter font: SIL Open Font License 1.1, bundled from `@fontsource/inter`.
- No third-party models, images, HDRIs or audio: the phones, set and lighting are built in code.
