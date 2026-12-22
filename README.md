# Spaceynyc — Ideas in Orbit

Portfolio of Steven Richardson (Space), live at [spaceynyc.dev](https://spaceynyc.dev).

Built with [Astro](https://astro.build) and plain [three.js](https://threejs.org). Static output, deployed on Vercel.

## Run

```sh
npm install
npm run dev       # http://127.0.0.1:4321
npm run build     # static site in dist/
npm run preview   # serve dist/
```

## Structure

- `src/pages/index.astro` — the home page: hero, work index, lab, services, about, contact.
- `src/pages/work/[slug].astro` — one page per project, generated from the `work` content collection.
- `src/content/work/*.md` — project content. Frontmatter holds title, number, year, kind, tech, colour, links and screenshot; the body is the story.
- `src/pages/hermes-sms/`, `privacy/`, `terms/` — SMS-compliance pages. Their copy backs a carrier-registered program; edit with care and keep the wording intact.
- `src/components/` — Astro components for each section plus header, footer, icons and lettering.
- `src/lib/` — the client-side graphics. Everything reflects one shared light studio, so a change there relights the whole site:
  - `chrome.ts` — the studio (GLSL) and the function that inflates flat lettering into chrome. Test: `node --test src/lib/chrome.test.ts`.
  - `hero-scene.ts` — cubes, orbit ring, stars and title. Falls back to `hero-poster.webp` without WebGL.
  - The intro is the first 6 seconds of `hero-scene.ts`; its timings are the constants at the top (`DRAW`, `BURST`, `TITLE`, `UI`, `END`). In dev, `__hero(2.4)` in the console freezes it at 2.4 s and `__hero()` resumes.
  - `motion.ts` — scroll energy (`pace`) that speeds up the looping scenes, and the pointer light on buttons and covers.
  - `chrome-type.ts` — turns any `[data-chrome]` word into live chrome. Use `<Chrome text="..." />` in pages.
  - `metal.ts` — the liquid metal behind the Lab. `services-scene.ts` — the four sculptures. `sculpture.ts` — shared parts.
- `src/lettering/` — the original traced "Ideas in Orbit", "Featured Work" and "What We Do" lettering, refilled with a shared chrome gradient.
- `src/styles/tokens.css` — colours, type scale, spacing and fonts. `global.css` holds base styles, buttons and chrome text. `motion.css` holds every page entrance and scroll-driven animation.
- `public/assets/` — self-hosted fonts (Neuropol, CC0; Inter, OFL), logo, sculpture models and posters. `public/screenshots/` — project thumbnails.
- `blender/` — source files for the sculptures. Not deployed.

## Notes

- Routes use trailing slashes (`trailingSlash: 'always'` in `astro.config.mjs`, mirrored by `vercel.json`).
- The intro plays once per browser session on `/`, never on a deep link. Any scroll, click or key skips it; `/?intro` replays it. If the 3D has not started after 6 s, the page appears without it.
- Motion respects `prefers-reduced-motion`: the scenes hold still, the metal renders once, the foil tape stops.
- Scroll-driven CSS uses `animation-name` etc., never the `animation` shorthand: the production minifier merges the timeline into it and browsers then drop the rule.
- No analytics, no external font or script requests.
