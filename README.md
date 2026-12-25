# Peppermoth

**Turn pictures, videos and pure math into dithered, halftoned and ASCII art.** Peppermoth is a free studio that runs in your browser on the GPU. Drop in a photo, or start with nothing and let it draw a lighthouse, a storm or a growing line pattern for you.

**[▶ Open it in your browser](https://clean09.github.io/peppermoth/?scene=leuchtturm)** · **[⬇ Download for Windows](https://github.com/clean09/peppermoth/releases/latest)** · **[✚ Add a scene](CONTRIBUTING.md)**

<p align="center">
<a href="https://clean09.github.io/peppermoth/?scene=auge"><img src="docs/live-auge.gif" width="19%" alt="Animated ASCII eye"></a>
<a href="https://clean09.github.io/peppermoth/?scene=leuchtturm"><img src="docs/live-leuchtturm.gif" width="19%" alt="Animated ASCII lighthouse"></a>
<a href="https://clean09.github.io/peppermoth/?scene=tannenbaum"><img src="docs/live-tannenbaum.gif" width="19%" alt="Animated ASCII Christmas tree"></a>
<a href="https://clean09.github.io/peppermoth/?scene=lagerfeuer"><img src="docs/live-lagerfeuer.gif" width="19%" alt="Animated ASCII campfire"></a>
<a href="https://clean09.github.io/peppermoth/?scene=nachtstrasse"><img src="docs/live-nachtstrasse.gif" width="19%" alt="Animated ASCII night street"></a>
</p>

No account, no upload, no tracking. Your files never leave your computer.

## Click a picture, get the scene

Every picture below is drawn by code. No photo or video went in. Each one opens as a live loop that you can change and export.

<table>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=nachtstrasse"><img src="docs/nachtstrasse.jpg" width="190" alt="Night street"></a><br>Night street</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=leuchtturm"><img src="docs/leuchtturm.jpg" width="190" alt="Lighthouse"></a><br>Lighthouse</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=auge"><img src="docs/auge.jpg" width="190" alt="The eye"></a><br>The eye</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=stadtnacht"><img src="docs/stadtnacht.jpg" width="190" alt="City at night"></a><br>City at night</td></tr>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=tannenbaum"><img src="docs/tannenbaum.jpg" width="190" alt="Christmas tree"></a><br>Christmas tree</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=lagerfeuer"><img src="docs/lagerfeuer.jpg" width="190" alt="Campfire"></a><br>Campfire</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=schneekugel"><img src="docs/schneekugel.jpg" width="190" alt="Snow globe"></a><br>Snow globe</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=feuerwerk"><img src="docs/feuerwerk.jpg" width="190" alt="Fireworks"></a><br>Fireworks</td></tr>
<tr><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=kamin"><img src="docs/kamin.jpg" width="190" alt="Fireplace"></a><br>Fireplace</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=kerze"><img src="docs/kerze.jpg" width="190" alt="Candle"></a><br>Candle</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=wunderkerze"><img src="docs/wunderkerze.jpg" width="190" alt="Sparkler"></a><br>Sparkler</td><td align="center"><a href="https://clean09.github.io/peppermoth/?scene=uhr"><img src="docs/uhr.jpg" width="190" alt="Almost midnight"></a><br>Almost midnight</td></tr>
</table>

## What you can do with it

![The Peppermoth studio with the scene City at night](docs/studio.jpg)

- **Dither and halftone** with ordered patterns, blue noise and error diffusion, one color or CMYK, with your own palettes.
- **ASCII in full color**, with many character sets from classic to Braille and runes, or your own characters.
- **Start from nothing.** Generators grow flowers, line art, patterns and whole scenes. Every seed gives a different picture, and the same seed always gives the same one.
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

The best first contribution is **a new scene**: one JavaScript file that draws onto a canvas. Peppermoth adds the ASCII look, the glow, the loop and the export. [CONTRIBUTING.md](CONTRIBUTING.md) shows how, step by step.

Small and well-described tasks are in the [good first issues](https://github.com/clean09/peppermoth/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). Made something nice? Show it in the [discussions](https://github.com/clean09/peppermoth/discussions).

## How it is built

Plain JavaScript and WebGL2, without a framework or a library. Even the typefaces were made for this project ([`fontgen.py`](app/tools/fontgen.py)).

| Path | What is inside |
|---|---|
| `app/index.html`, `app/app.js` | Entry point and main program |
| `app/shaders*.js`, `app/engine.js`, `app/graph.js` | Shaders and the render graph |
| `app/make*.js` | Generators and scenes |
| `app/stl-*.js`, `app/recipes.js` | Looks in the style library |
| `app/lang/` | English texts |
| `app/desktop/` | Windows app (C#, WebView2) |
| `app/tests/`, `app/tools/` | Tests and checks |

You will see `DotLab` in many places in the code. That was the project's first name. Most code comments are in German; issues and pull requests in English or German are both fine.

## The name

The peppered moth hides on birch bark because its wings are nothing but small black and white specks. From a distance they blend into gray. That is exactly how dithering works.

## License

[MIT](LICENSE). What you make with Peppermoth is yours. The Windows download also contains Microsoft .NET and WebView2 files under their own licenses, which are included in the zip.
