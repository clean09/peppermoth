# Demo films

Short, fast, abstract. Every frame comes out of the real app; there is no footage and no separate renderer.
Watch them with sound: **[clean09.github.io/peppermoth/demos](https://clean09.github.io/peppermoth/demos/)**

| Film | Length | Idea |
|---|---|---|
| `cuts` | 20 s | the long one: bodies, match cuts, type as a window, a wall of 64 |
| `match` | 8 s | one knot, 40 rasters |
| `tunnel` | 8 s | one flight, a new raster on every beat |
| `pulse` | 8 s | dots explode on the beat and shrink back into a body |
| `type` | 8 s | characters only |

## Render one

You need Node.js 22 or newer, Chrome or Edge, and ffmpeg. The sound also needs Python with numpy and scipy. Run this in the repository folder:

```bash
node -p "JSON.stringify(require('./demos/films.js').films.match)" | python demos/tools/music.py demos/out/match.wav
node demos/tools/render.js match
```

The result is `demos/out/match.mp4`. Leave out the first line for a silent film. Clips that already exist are reused, so delete `demos/out/clips` after changing one. If your browser is not found, set `BROWSER` to its path.

## Add your own film

1. Open [`films.js`](films.js) and add an entry to `films`. This is a complete film of eight cuts, 1.6 seconds long:

   ```js
   films.mine = { title: 'MINE', cuts: run('gyro', ['inkRed', 'dotsBig', 'lines', 'textKana', 'bitCandy', 'rings', 'dotsAcid', 'ink'], 6) };
   ```

   The numbers are frames: 12 are one beat, 6 half a beat, 3 a sixteenth.
2. Pick from the bodies in [`../app/makeform.js`](../app/makeform.js) and the looks in [`looks.js`](looks.js), or add new ones. A look is a plain style setting of the app.
3. Render it and open a pull request with the change to `films.js` and a link to the video. Please don't commit the video itself.

Two things make a film work: change only one thing per cut (the body or the raster), and put the big changes on the beat.

| File | What it does |
|---|---|
| `films.js` | the cut lists |
| `looks.js` | the rasters |
| `stage.js` | layouts: full, word, strips, bars, zoom, wall, end |
| `tools/render.js` | clips through the app, then the cut, then ffmpeg |
| `tools/music.py` | synthesizes the sound from the cut list |
| `tools/web.sh` | small versions for the web page and the README |
| `index.html` | the web page; its videos live in the release [`demos`](https://github.com/clean09/peppermoth/releases/tag/demos), not in the repository |
