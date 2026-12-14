# ORBIT

**A pocket sound garden. A small escape from the scroll.**

A mobile-first, browser-generated musical instrument. Plant notes on four
orbital rings; a twelve-step sweep turns them into endlessly looping music.
No accounts, API keys, remote audio assets, analytics, or runtime dependencies.

## Play

- Press **Let it play** to unlock audio.
- Tap a dot to plant or remove a note.
- Explore **Moonrise**, **Soft rain**, and **Daybreak**. Changing moods grows a
  new pattern with a matching harmony, timbre, and tempo.
- Adjust the pace or grow a **New constellation**.
- **Share** encodes the complete garden in a URL fragment. Nothing is uploaded.
- **Download** renders a stereo, 16-bit PCM WAV. Three warm-up loops allow the
  note tails and delay to settle before extracting one loop.

Patterns autosave to local storage when available. Storage and clipboard
failures are reported visibly. Shared links take priority over saved patterns;
editing an imported garden removes the original fragment to avoid stale links.
Playback pauses when the tab is hidden. Audio only starts after interaction.

## Accessibility

Keyboard: Tab to the note garden, arrow keys to move between steps and rings,
Enter or Space to toggle a note. Space outside a control plays or pauses.
Notes expose pitch, step, and pressed state to assistive technology. Dialogs
support Escape. Reduced-motion preferences disable pulsing and continuous
sweep motion. Both light and dark themes follow the system, with a manual switch.

## Run and test

Serve this directory with any static HTTP server. ES modules do not run
reliably through `file://`. No installation or build step is required.

With Node.js 20 or newer:

```sh
node --test garden.test.mjs
```

Core logic tests cover seeded generation, shared-pattern validation, editing,
and WAV encoding. Use a current Safari, Chrome, Edge, or Firefox for Web Audio.
Sound output depends on the device volume and browser audio policy.

## GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) runs the tests, uploads only
the six public assets, and deploys through GitHub Actions on pushes to `main`
or a manual dispatch. Set **Settings → Pages → Source → GitHub Actions**.
All asset paths are relative, including the favicon, so repository Pages
subpaths work without configuration.

Public assets: `index.html`, `styles.css`, `app.mjs`, `garden.mjs`, `audio.mjs`,
and `icon.svg`. The site makes no external resource requests.
