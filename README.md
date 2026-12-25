# Peppermoth

**Turn pictures, videos and pure math into dots, lines, pixels and characters.** Peppermoth is a free dither, halftone and ASCII studio that runs in your browser on the GPU.

<a href="https://clean09.github.io/peppermoth/demos/"><img src="docs/cuts.webp" width="100%" alt="Abstract bodies cut fast through halftone, dither and ASCII looks"></a>

**[▶ Watch the films with sound](https://clean09.github.io/peppermoth/demos/)** · **[✚ Open the studio](https://clean09.github.io/peppermoth/?scene=gitterkugel)** · **[⬇ Download for Windows](https://github.com/clean09/peppermoth/releases/latest)**

Every frame above comes out of the app. No footage, no stock, no 3D program. No account, no upload, no tracking either: your files never leave your computer.

<table>
<tr><td width="50%"><a href="https://clean09.github.io/peppermoth/demos/"><img src="docs/match.webp" width="100%" alt="One knot turns while its raster changes"></a><br><b>Match.</b> One knot, 40 rasters</td><td width="50%"><a href="https://clean09.github.io/peppermoth/demos/"><img src="docs/pulse.webp" width="100%" alt="Dots explode and shrink back into a body"></a><br><b>Pulse.</b> The dot size follows the beat</td></tr>
</table>

The films are lists of cuts in [`demos/films.js`](demos/films.js). [Cut your own](demos/README.md) and send it in.

## Click a picture, move it yourself

Each one opens as a seamless loop in the studio. Change the body, the raster and the colors, then export it as video, GIF or PNG.

<table>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=punktkoerper"><img src="demos/media/punktkoerper.jpg" width="200" alt="Dot body"></a><br>Dot body</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=gitterkugel"><img src="demos/media/gitterkugel.jpg" width="200" alt="Hollow sphere"></a><br>Hollow sphere</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=kobaltknoten"><img src="demos/media/kobaltknoten.jpg" width="200" alt="Cobalt knot"></a><br>Cobalt knot</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=stachel"><img src="demos/media/stachel.jpg" width="200" alt="Acid spikes"></a><br>Acid spikes</td></tr>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=saeulenfeld"><img src="demos/media/saeulenfeld.jpg" width="200" alt="Pillar field"></a><br>Pillar field</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=punkttunnel"><img src="demos/media/punkttunnel.jpg" width="200" alt="Dot tunnel"></a><br>Dot tunnel</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=bitwuerfel"><img src="demos/media/bitwuerfel.jpg" width="200" alt="Bit cube"></a><br>Bit cube</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=scheiben"><img src="demos/media/scheiben.jpg" width="200" alt="Stack of slices"></a><br>Stack of slices</td></tr>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=linienband"><img src="demos/media/linienband.jpg" width="200" alt="Line ribbon"></a><br>Line ribbon</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=kanasturm"><img src="demos/media/kanasturm.jpg" width="200" alt="Kana storm"></a><br>Kana storm</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=bittunnel"><img src="demos/media/bittunnel.jpg" width="200" alt="Bit tunnel"></a><br>Bit tunnel</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=punktband"><img src="demos/media/punktband.jpg" width="200" alt="Cobalt ribbon"></a><br>Cobalt ribbon</td></tr>
</table>

There are also more than 30 drawn scenes, from a lighthouse to a city at night. You find them in the app under "From scratch".

## What you can do with it

![The Peppermoth studio with the scene Hollow sphere in red](docs/studio.jpg)

- **Dither and halftone** with ordered patterns, blue noise and error diffusion, one color or CMYK, with your own palettes.
- **ASCII in full color**, with many character sets from classic to Braille and runes, or your own characters.
- **Start from nothing.** Generators build abstract 3D bodies, line art, patterns, flowers and whole scenes. Every seed gives a different picture, and the same seed always gives the same one.
- **Browse the style library** and see each look on your own picture before you pick it.
- **Stack effects** such as glow, CRT, glitch, pixel sorting and watercolor, and limit each one to a part of the picture.
- **Move things.** Keyframes, seamless loops, wind, weather and effects that react to music.
- **Go deeper in the Lab**, where the whole chain is a node graph you can rewire.
- **Export** PNG, SVG, text, GIF and video.
- **Live wallpaper** in the Windows app.

![The style library shows every look on your own picture](docs/library.jpg)

The interface comes in English and German and picks your browser's language.

## Install

**Browser:** [open the app](https://clean09.github.io/peppermoth/). It needs WebGL2, which current versions of Chrome, Edge, Firefox and Safari support. It is developed and tested mainly in Chromium browsers.

**Windows:** download the zip from the [latest release](https://github.com/clean09/peppermoth/releases/latest), unpack it and run `Peppermoth.exe`. The app is not code-signed, so Windows may warn you once: click "More info", then "Run anyway". The zip is built from this repository by [GitHub Actions](.github/workflows/release.yml).

**From source:** there is no build step and there are no dependencies. You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/clean09/peppermoth.git
cd peppermoth
npm start        # http://localhost:8765
npm test
```

## Contribute

Three good ways to start, from small to big: **cut a film** (a few lines in a list), **add an abstract body** (one distance function), or **draw a scene** (one JavaScript file). [CONTRIBUTING.md](CONTRIBUTING.md) shows how, step by step.

Small and well-described tasks are in the [good first issues](https://github.com/clean09/peppermoth/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). Made something nice? Show it in the [discussions](https://github.com/clean09/peppermoth/discussions).

## How it is built

Plain JavaScript and WebGL2, without a framework or a library. Even the typefaces were made for this project ([`fontgen.py`](app/tools/fontgen.py)).

| Path | What is inside |
|---|---|
| `app/index.html`, `app/app.js` | Entry point and main program |
| `app/shaders*.js`, `app/engine.js`, `app/graph.js` | Shaders and the render graph |
| `app/make*.js` | Generators and scenes, abstract bodies in `makeform.js` |
| `demos/` | The films: cut lists, renderer, sound |
| `app/stl-*.js`, `app/recipes.js` | Looks in the style library |
| `app/lang/` | English texts |
| `app/desktop/` | Windows app (C#, WebView2) |
| `app/tests/`, `app/tools/` | Tests and checks |

You will see `DotLab` in many places in the code. That was the project's first name. Most code comments are in German; issues and pull requests in English or German are both fine.

## The name

The peppered moth hides on birch bark because its wings are nothing but small black and white specks. From a distance they blend into gray. That is exactly how dithering works.

## License

[MIT](LICENSE). What you make with Peppermoth is yours. The Windows download also contains Microsoft .NET and WebView2 files under their own licenses, which are included in the zip.
