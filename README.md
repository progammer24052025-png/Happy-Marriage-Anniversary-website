# Happy 4th Anniversary, Priti Didi & Parth Jiju ❤️

A 3D, scroll-driven anniversary surprise built from a single photo (Three.js, no build step).

- Tap the sealed envelope → romantic music starts (an original tune generated in the browser)
- The photo floats in a gold frame, dissolves into stars, and the stars become a beating heart
- Fly past sky lanterns for each year together (2023–2026)
- Finale with a personal letter, fireworks and "Light a diya & make a wish"

## Edit
- Text: `index.html`
- Photo: `assets/photo.jpg`
- Use your own song: add `assets/music.mp3` and set `MUSIC_FILE` at the top of `main.js`

## Run locally
```
python -m http.server 5173
```
Then open http://localhost:5173

## Deploy
Static site — import this repo in Vercel (Framework preset: **Other**, no build command).
