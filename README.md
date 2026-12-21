# SKYSHOW — Personal Light Art

A private, browser-based drone-inspired portrait light show.

## Run locally

```bash
npm install
npm run dev
```

## Features

- Upload a portrait image (JPG, PNG, WebP; up to 12 MB)
- Convert sampled image pixels into a glowing particle portrait
- Animate particles into formation and transform them into a heart
- Record a WebM video preview and download it
- All image processing and recording happen locally in the browser

## Privacy

The selected image is read by the browser and processed in an in-memory canvas. No image is sent to a server. The generated video is held as a local browser object URL.

## Note

This is a stylized drone-light-art simulation, not a photorealistic face reconstruction or a physically accurate drone simulator. The portrait likeness depends on the source image, lighting and framing.
