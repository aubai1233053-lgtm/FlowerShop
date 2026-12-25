# Elegant Flower Shop

A bilingual (English and Arabic) floral atelier where visitors design a bouquet from real flower photographs, then download it or send it to the shop on WhatsApp.

## Run it

```powershell
npm install
npm run dev      # http://localhost:3000
npm test         # engine, store, search, message and translation tests
npm run build    # writes the finished static site to ./out
```

Upload the `out` folder to any static host (Vercel, Netlify, Cloudflare Pages, ordinary web hosting). There is no server, database or account system to maintain.

## Before you launch: add the shop's details

Open `lib/config.ts` and fill in the WhatsApp number (digits only, with country code), phone, Instagram, Facebook, address, map link and opening hours. Anything left empty is shown as "To be announced"; nothing is invented. Set `siteUrl` to your real domain so search engines and shared links work. On Vercel this happens by itself: the site uses the project's production address.

You can also set `NEXT_PUBLIC_WHATSAPP_NUMBER` and `NEXT_PUBLIC_SITE_URL` as environment variables at build time.

All text lives in `lib/i18n/en.ts` and `lib/i18n/ar.ts`. The build fails if one language is missing a line. Arabic colours agree with feminine flower names through the `feminine` list at the end of `ar.ts`; add a new flower there if its Arabic name is feminine.

## How it is built

| Part | Where |
| --- | --- |
| Pages | `app/[lang]/` |
| Studio interface | `components/studio/` |
| Arrangement algorithm | `lib/engine/arrange.ts` |
| Canvas renderer, shared by studio and export | `lib/engine/render.ts` |
| PNG export, details sheet, WhatsApp message | `lib/export.ts` |
| Undo, redo and saving in the browser | `lib/store.ts` |
| Flowers, colours, sizes, "recently added" dates | `lib/catalog.ts` |
| Search, with everyday flower and colour names in both languages | `lib/filter.ts` |

- **Next.js static export**: both languages are real HTML pages with correct direction, titles and `hreflang`, so they are fast and searchable.
- **Canvas 2D**: the studio and the download use the same drawing code, so the image always matches the design.
- **Flowers and greenery** are real photographs. Every bloom receives the bouquet's own light and casts a soft shadow on what lies below it. Blooms never hide each other completely, and the paper grows with the number of flowers.
- **Paper, ribbon and cut stems** are 3D shapes, folded and lit ahead of time as light maps, then coloured in the browser. Any colour works with any style. The files ending in `-s` are small versions for the buttons of the studio.
- **Downloads** are PNG files of 2400 × 3000 pixels, enough for an 8 × 10 inch print. A device short of memory falls back to a smaller size.

Bouquet references such as `EFS-2026-7K3QM4` are random names for a design. They are not stored on a server, so the shop needs the customer's image or message to see the bouquet.

## Flower photos

The website uses the finished images in `public/flowers` and `public/decor`, listed in `lib/assets.json`. They are made from the cut-out photos in `tools/masters`:

```powershell
python tools/build_flowers.py            # every flower, about 45 seconds
python tools/build_flowers.py rose tulip # only these
```

For every colour the script picks the best photos. One that really has the colour counts for more, but a clearly better photo of a neighbouring colour can come first. It then gets a new pigment (`tools/pigment.py`): folds and highlights take the tones that real petals of that colour have, while the photo's own veins and variation stay. Leaves, stems and stamens keep their natural colour. At the end, all photos of one colour are brought a little closer together.

To add your own photo:

1. Save the bloom with a transparent background as `tools/masters/rose-red-d.webp` (flower, colour, next free letter), 600 pixels or larger.
2. Next to it, save `rose-red-d.json` with `{"view": "front", "color": "red"}`. The view is `front`, `quarter`, `side` or `bud`: the arranger places turned blooms towards the rim.
3. In `tools/photos.json`, add `"rose-red-d": {"quality": 9, "recolour": "good", "photos": ["my-photo"]}`.
4. In `tools/photo-credits.json`, add who took it: `"my-photo": {"title": "Red rose", "by": "Your name", "lic": "Own photo", "licurl": "", "page": ""}`. The script stops if this is missing.
5. Run the script.

More settings for difficult photos (cut stems, stamens, two-tone petals, colours a photo should never be given) are listed at the top of `tools/build_flowers.py`.

Photographers and licences appear on the site's Photo credits page (`lib/credits.json`, written by the same script). Some licences (CC BY) require that page to stay.

## Paper, ribbons and other pictures

| Script | Makes |
| --- | --- |
| `tools/render_wraps.py` | Light maps of the six wrapping styles in `public/maps`, about ten minutes |
| `tools/render_bows.py` | Light maps of the four bows and of the ribbon round the waist in `public/maps` |
| `tools/render_stems.py` | Cut stems below the bow in `public/maps` |
| `tools/render_pearls.py` | Pearl sprays in `tools/masters` |
| `tools/compose_hero.py` | Homepage hero, social card, step 1 and story pictures in `public/img` |
| `node tools/render_steps.mjs` | Homepage steps 2 and 3, drawn with the studio's own engine. Run `npm run build` once before |

The Python scripts need numpy, opencv, scipy and Pillow. The scripts for paper, bows and steps also use Microsoft Edge or Chrome. The website itself needs none of this.

After changing flower photos or the paper, run `compose_hero.py` and `render_steps.mjs` again, so the homepage shows the same flowers as the studio.
