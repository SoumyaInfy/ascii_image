# ASCII Tales

Turn one or two photos into ASCII portraits, choose a story moment, and export a short animated video.

## Run locally

```bash
npm install
npm run dev
```

## Current features

- Client-side JPG, PNG and WebP image upload (up to 15 MB each)
- Faithful pixel-sampled ASCII conversion using Canvas
- Live detail, contrast, brightness and inversion controls
- One- or two-character story presets: solo portrait, proposal, hug, heartbreak, tears and celebration
- Download ASCII text or record a 6-second animated WebM story
- All image processing and video rendering happen locally in your browser

## Important limitation

Story presets animate the layout and add visual effects around the original ASCII portraits. They do not synthesize new body poses or change the people in the source photos. MP4 export and more advanced pose-aware animation are future improvements.
