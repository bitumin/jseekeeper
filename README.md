# JSEE Keeper

Save-game editor for Baldur's Gate 2 (BG2), Throne of Bhaal and the Enhanced Editions, written in
JavaScript for the browser. Based on the classic Keeper editors for Windows.

It opens a `BALDUR.gam` file, edits it in memory and lets you download the result. Nothing is uploaded.

## Get started

The app is plain HTML, CSS and JavaScript modules (web components, no framework), so there is no build
step: everything under `public/` is served as it is.

```bash
npm install
```

```bash
npm run dev
```

Navigate to [localhost:8080](http://localhost:8080). `npm install` only brings a small static file server;
any other one pointed at `public/` works too.

## Tests

```bash
npm test
```

## Deploying

Publish the contents of `public/` to any static host. `public/_headers` sets caching and security headers
on Cloudflare Pages. The canonical URL, sitemap and social tags point at `https://jseekeeper.pages.dev/`;
change them in `public/index.html`, `public/sitemap.xml` and `public/robots.txt` if the site moves.

After adding or removing a JavaScript module, refresh the preload list of `index.html`:

```bash
npm run preloads
```

## Layout

- `public/src/lib/GamV20Editor.js` reads and writes the GAM file (no DOM, also runs in Node). Fixed-size
  fields are edited in place; effects, global variables and journal entries can be added and removed.
- `public/src/data/` holds the field offsets, record layouts and the game's ID tables.
- `public/src/components/` holds the custom elements: `jsee-app`, `jsee-character`, `jsee-records`, `jsee-tabs`.

## License

[GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)
