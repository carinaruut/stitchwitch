# Stitch Witch

Stitch Witch is a free, open-source color-chart designer for knitting, crochet, and cross stitch. It runs entirely in the browser without accounts, analytics, a backend, or a database.

## Features

- Draw, fill, select, move, mirror, and repeat pattern sections
- Name palette colors, record yarn or thread details, reorder entries, and switch stitch colors
- Preview knit, cross-stitch, and single-crochet stitches
- Track row and stitch progress with auto-scroll, fullscreen, and wake lock
- Save editable pattern and Tracker files with automatic local backups
- Export numbered PNG charts and color or symbol PDFs
- Responsive English and Estonian interface

## Development

Requires Node.js 22.13+ and pnpm 11.17+.

```sh
pnpm install
pnpm dev
```

Use `pnpm typecheck` for static checks, `pnpm build` to create `dist/`, and `pnpm preview` to preview the production build.

## Project Files

**Draw Pattern** saves a `.stitch-project` file containing the color chart and its Tracker progress. Legacy `.stitch-pattern` and `.stitch-tracker` files remain importable.

**Live Pattern** records knitting instructions and progress without a chart. Use **Save** to download a `.stitch-live` backup and **Open** to restore it. To knit another item, choose **Knit Again** to open an editable copy with every part ready to start at Row 1. Use **Download** for written PDF or plain-text instructions.

Both workspaces autosave in browser storage. Download backups regularly because clearing site data removes local copies.

## Deployment

The app is fully static and uses hash routing with a relative base path. Build with `pnpm build`, then publish `dist/` to GitHub Pages or another static host.

## License

Licensed under the [MIT License](LICENSE).
