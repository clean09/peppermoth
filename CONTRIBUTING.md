# Contributing to Peppermoth

Thanks for helping! English and German are both welcome. If this would be your first pull request ever, that's fine: pick a [good first issue](https://github.com/clean09/peppermoth/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22), say in a comment that you'd like to do it, and ask if anything is unclear.

## Set up

You need [Node.js](https://nodejs.org/) 20 or newer. There is nothing to install and nothing to build.

```bash
git clone https://github.com/<your-name>/peppermoth.git   # your fork
cd peppermoth
npm start        # http://localhost:8765, reload the page after a change
```

## Cut a film

A demo film is a list of cuts: which body, which look, how many frames. [demos/README.md](demos/README.md) explains it with a complete example. You don't have to touch the app for this.

## Add an abstract body

1. In [`app/makeform.js`](app/makeform.js), write a distance function: for a point in space, how far away is the surface? The existing ones are one or two lines each. Add yours to `map()` below the last one, with the next number: `if(F==12){ … }`.
2. Add its id and name to the end of `FORMS`, in the same order.
3. Use the loop phase as `T*ph` times a **whole number**. Then the end of the loop meets the start.
4. Look at it: open `http://localhost:8765/?scene=punktkoerper` and pick your body in the panel.

## Add a scene

A scene has two parts: a **generator** that draws, and an entry that gives it a name and a look.

1. **Copy a small generator.** [`app/makecandle.js`](app/makecandle.js) is a good start. Save it as `app/make<yours>.js` and change the id in `L.reg('candle', …)`.
   - `build(p, seed, W, H)` prepares random positions once. Use the seeded `M.rng(…)`, never `Math.random()`, so that a seed always gives the same picture.
   - `draw(…)` paints one moment onto a normal 2D canvas. Make every movement repeat a whole number of times within the loop, then the end meets the start.
   - `params` lists your sliders. The panel builds itself from it.
2. **Add the entry.** Append a line to the `SCENES` list in [`app/makescene16.js`](app/makescene16.js):
   ```js
   { id: 'myscene', label: 'Meine Szene', sub: 'Sea · Moon', kind: 'mygenerator', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() }
   ```
3. **Load the file** in `app/index.html`, next to the other `make*.js` files, and add it to the list in `app/desktop/DotLab.csproj` so the Windows app gets it too. The start screen counts the scripts: if `npm test` complains about the number, raise it in `app/index.html`.
4. **Look at it:** open `http://localhost:8765/?scene=myscene`.
5. **Translate the labels.** Labels in the code are German; the English text goes into `app/lang/en-g8.js`. Don't speak German? Write English in both places and say so in the pull request.

What makes a scene work: one clear subject, a dark background, strong colors, and not too much pure white. ASCII swallows small details.

## Before you open a pull request

```bash
npm test
```

Please also open the app once and check that the browser console shows no errors. A screenshot or a short clip in the pull request helps a lot.

Ground rules: no new dependencies, no requests to outside servers, no material you don't have the rights to. If a change affects saved projects, raise `STATE_VERSION` and extend `migrate()` in `app/app.js` so that old projects still open.

## Report a bug

Tell us what you did, what you expected and what happened, plus your browser and graphics card. In the app, **File → Copy error log** gives you useful details.
