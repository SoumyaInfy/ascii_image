# ASCII Tales

Turn a photo into a piece of ASCII art, then export a short video from your browser.

## Run locally

```bash
npm install
npm run dev
```

## Current features

- Client-side image upload (JPG, PNG, WebP; up to 15 MB)
- Canvas pixel sampling converted into a brightness-based character ramp
- Live controls for character density, contrast, brightness and inversion
- Export the generated characters as a text file
- Record a short animated ASCII video in WebM format using the browser's Canvas and MediaRecorder APIs

No image is uploaded to a server. Video recording and image conversion happen locally in your browser.

## Notes

Video export currently uses WebM (supported by modern Chromium-based browsers and other browsers with MediaRecorder WebM support). MP4 export and story-specific character animation are planned for a later iteration.
