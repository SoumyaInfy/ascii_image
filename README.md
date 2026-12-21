# SKYSHOW — A personal drone-light story

A browser-based, local-first light-show experience. The visitor uploads a portrait; the browser detects the largest face and creates a sparse monochrome drone-light formation. The show then moves through a heart and directly into a paired-portrait proposal tableau. The second portrait is generated from the project owner's supplied reference photo.

## Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL shown in the terminal (normally http://localhost:5173).

## Show sequence

1. **Her portrait** — face landmarks are detected in the uploaded photo; the largest face is selected for group photographs.
2. **Heart** — a white drone-light heart appears above the horizon.
3. **Proposal reveal** — an expanding circular halo and radial sparkles reveal both portraits together: her uploaded photo on one side and the project owner's fixed drone portrait on the other. Beneath them, a standing figure and a kneeling figure appear under the heart, with a highlighted ring.
4. **Fireworks** — animated rockets rise from the bottom of the sky, burst into white and warm-gold sparks, and fade. Soft rising tones and bell-like chimes accompany the effects; sound can be muted.

The sequence starts automatically after a successful photo upload and loops. Use **Record the show** to capture a WebM clip.

## Image support and privacy

- JPG, PNG and WebP up to 12 MB.
- Face analysis and image sampling happen in the browser.
- The photo is not uploaded to an application server.
- MediaPipe's WASM runtime and face-landmark model are downloaded from their configured public CDNs on first use; the image itself remains local.
- The fixed portrait is stored as compact point coordinates, not as the source photo.

## Limitations

This is a stylized drone-light simulation, not a physical drone simulator. Face likeness depends on image quality, face angle, lighting, occlusion and detector accuracy. It works best with a clearly visible, well-lit face. Firework audio is synthesized in the browser and can be muted.