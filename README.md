# Reel Maker

A browser-based app that turns a short movie idea into a vertical (9:16) reel: AI-generated script, scene images, narration (TTS), optional subtitles, and a single downloadable MP4.

**Repository:** `reel_maker_jea` (portfolio / public GitHub)

## Features

- **Script** — Gemini turns your idea into scenes (description + narration), with optional max scene count and per-scene editing or deletion.
- **Images** — Per-scene image generation with optional anchor references; YouTube-style title, description, and thumbnail helpers.
- **Translation** — Translate narrations while keeping originals; toggle Original / Translated for editing and TTS.
- **Audio** — Gemini TTS or optional ElevenLabs; audio cache clears when narration or translation changes so video matches the active text.
- **Video** — FFmpeg.wasm assembles images + audio into 720×1280 MP4 with optional burned-in subtitles.
- **Assistant** — Inline chat with tool calls (script, translate, YouTube metadata) wired to the same UI state as the buttons.

## Tech stack

- **React 19** (Create React App, `react-scripts`)
- **Tailwind CSS**
- **Google Gemini** (`@google/genai`) — text, image, TTS, chat + function calling
- **ElevenLabs** (optional) — REST TTS when selected in the UI
- **FFmpeg.wasm** — client-side video assembly
- **COI / SharedArrayBuffer** — headers via `setupProxy.js` for FFmpeg

## Prerequisites

- **Node.js** LTS (e.g. 18+ or 20+)
- **npm**
- A **Gemini API key** ([Google AI Studio](https://aistudio.google.com/))

## Setup (Windows)

From the project root (PowerShell or Command Prompt):

```powershell
cd path\to\reel_maker_jea
copy .env.example .env.local
```

Edit `.env.local` and set `REACT_APP_GEMINI_API_KEY`. Optionally set `REACT_APP_ELEVENLABS_API_KEY` if you use ElevenLabs voices.

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).  
(Equivalent: `npm start`.)

## Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `REACT_APP_GEMINI_API_KEY` | Yes (for AI features) | Gemini for script, images, default TTS, chat, translation, YouTube helpers |
| `REACT_APP_ELEVENLABS_API_KEY` | No | ElevenLabs TTS when that provider is selected in the UI |

CRA reads `.env`, `.env.local`, etc. at **dev server start** — restart after changing env files.

See `.env.example` for a template (placeholders only).

## Production build

```powershell
npm run build
```

Output is in the `build/` folder (served as static files; configure your host for SPA routing if needed).

## Security notes for contributors

- Do **not** commit `.env`, `.env.local`, or any file containing real API keys.
- This repo uses **only** `process.env.REACT_APP_*` in source — **no hardcoded Gemini or OpenAI keys** in `src/` or `public/`.
- **Risky (local only):** `.env.local` often holds real keys. It must stay ignored. Verify before pushing:

  ```powershell
  git check-ignore -v .env.local
  ```

  If `.env.local` was ever committed, remove it from Git history and **rotate** your API keys.

- If you add screenshots or demos, avoid capturing keys in the image.

## License

Add a `LICENSE` file if you want to specify terms for your portfolio repo.
