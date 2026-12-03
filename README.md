# KAIRO Build: scroll-driven 3D construction site (prototype)

A front-end prototype of a cinematic construction-company website, built with **Three.js + GSAP + Lenis** on **Vite**.
KAIRO Build and Harbor Point are fictional. All 3D models, textures and signage are generated in code, so there are no image or model downloads.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in /dist (Netlify: build "npm run build", publish "dist")
npm run preview
```

## The experience (top to bottom)

| # | Chapter | What happens | Where |
|---|---------|--------------|-------|
| 1 | Hero | A tower crane slews over the KAIRO wordmark, lowers its hook (cable length is a `lerp` on scroll), and lifts the "I", a real extruded I-beam, out of the logo. The beam swings as a pendulum (`rotation.z = sin(t*2)*0.03`). Live HUD: hook height, load, slew angle. | `src/scenes/hero.js` |
| 2 | Services | Split screen. Top half: a 3D dump truck (`wheelRotation = distance / radius`). Bottom half: an HTML services track moving sideways (`translateX = -p * (trackWidth - viewport)`). | `src/scenes/truck.js` |
| 3 | Portal | The panel drops away, the camera swings behind the truck, the container doors open about 110°, and the camera flies into the dark interior. At full black the next scene is swapped in. | `src/scenes/truck.js` |
| 4 | Time-lapse | A street rendered as 5 "photos" from one fixed tripod, crossfaded by a GLSL shader (grain, vignette, exposure flicker). Day counter: `day = round(1 + p * 639)`, with phases at fixed days. | `src/scenes/timelapse.js` |
| 5 | Floor picker | A 15-storey tower with 15 invisible hit strips. Hover or tap shows a highlight band and a "Level 07" label; click flies the camera through the glass into the floor. | `src/scenes/tower.js` |
| 6 | Contact | A short lead form with validation, phone formatting, and loading and success states. It already carries `data-netlify="true"`. | `src/ui/leadForm.js` |

## Architecture

- **One renderer, one canvas, many scenes.** `src/core/director.js` maps each `<section class="chapter">` (tall, with a sticky 100svh `[data-stage]`) to a 0–1 progress value. It then draws each visible scene into a **scissor viewport that follows the stage's DOM rect**, so the 3D and the HTML scroll in lockstep. A chapter can hold several scenes that hand over at fixed progress values; that is how the container portal swaps in the time-lapse while the screen is black.
- **Scene module contract:** `{ scene, camera, update(p, t, dt), render(renderer), resize(w, h), onEnter(), onExit() }`.
- **Single clock:** the GSAP ticker drives Lenis, then the director, in the same frame, so the DOM and WebGL never drift apart.
- **Models:** `src/models/`. The crane lattice is about 500 struts in a single `InstancedMesh`. Props are instanced, and the tower's slabs and columns use `mesh.count` as construction progress.
- **Textures:** `src/core/textures.js` draws concrete, asphalt, tread, corrugation normal maps, facades and signage on `<canvas>` at runtime.

## Performance choices (mid-range phones, iOS Safari)

- Pixel ratio capped (1.75 desktop, 1.5 touch); no MSAA on touch; one shadow-casting light per scene.
- Only on-screen scenes render. A stage that fully covers the viewport hides everything drawn behind it.
- The time-lapse is **baked once** into 5 textures (supersampled, then tone-mapped to 8-bit), so scrolling it costs one full-screen quad.
- Shaders are compiled and photos baked during idle time (`director.prewarm()`), before the visitor gets there.
- Rendering pauses when the tab is hidden; `prefers-reduced-motion` disables smooth scroll and CSS motion.
- There is no scroll locking (it causes jumps on iOS). Scrolling away while inside a floor exits it instead.
- Bundle: about 225 KB of JS gzipped, three.js included. Fonts are self-hosted via Fontsource.

## Taking it to production

- **Real assets:** swap the procedural models for glTF from Blender. Compress meshes with Draco or Meshopt, textures with KTX2 (`gltf-transform optimize`), and load them via `GLTFLoader` + `KTX2Loader`. The scene modules don't change.
- **Real photos:** to use real site photography in the time-lapse, load 5 images into `photos[]` in `timelapse.js` instead of baking.
- **Lead form:** on Netlify, replace `fakeSubmit()` in `leadForm.js` with the commented `fetch` call.
- `?instant` in the URL turns off scroll easing. It's a hook for automated screenshot tests.
