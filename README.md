# Mharvs Virtual Studio (formerly DropCut AI)

A local-first web video editor: React/Vite frontend + FastAPI backend + FFmpeg + OpenAI Whisper, with a bot workforce, an isometric 3D virtual workplace, and a lavender/dark pro-editor theme.

## Studio batch (theme, silence, generate, animation)
- **Theme** — dark near-black + lavender/violet accents, waveform A1 track, transport bar (play, 1x/2x/4x, time/frames), Export button, silence inspector beside the edit column.
- **Silence inspector** — SAVED stats + presets (CONSERVATIVE / BALANCED / AGGRESSIVE) + advanced sliders (threshold dB, min duration, min keep, padding) re-running fast silence detection (`POST /api/silence/{id}`); **Auto-delete detected silence** toggle (default ON) and per-silence manual delete chips; **Ripple compress** toggle closes timeline gaps so captions/audio stay in sync.
- **Generate panel** — prompt → procedural picture or animation (local canvas engine, no cloud): keyword-driven palettes/elements/motion (sunset, ocean, forest, space, neon city; zoom/pan/spin). Animations record via MediaRecorder to WebM (backend remuxes to fix the missing duration header); pictures can be animated with Ken Burns.
- **Animation Bot** — Zoom in / Zoom out / Pan sweep / Ken Burns via FFmpeg `zoompan` (`POST /api/animate`), output lands in the media bin. **Generator Bot** runs the prompt engine. Add-bot form accepts all roles, so more bots can always be added.
- **Virtual workplace** — isometric SVG 3D floor at the top: glass walls, night windows, desks + monitors + cube-head bots per worker (role colors), plants, sofa, walking courier; screens flicker and bots bob while working, ✓/! badges when done/error.
- Audio-less clips (e.g. generated animations) render safely: the original-audio chain is skipped and silence or the music bed fills the output.

## Requirements
- Python 3.10+
- Node.js 18+
- FFmpeg and ffprobe installed and available on PATH
- For Whisper: internet access on first run to download the model

## Run backend
```bash
cd backend
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Set `WHISPER_MODEL=base` (or `small`, `medium`) if desired. First analysis downloads the model.
For Apple Silicon / CPU, `base` is a reasonable starting point. Whisper can be slow on CPU.

## Run frontend (new terminal)
```bash
cd frontend
npm install
npm run dev
```
Open the URL printed by Vite (normally http://localhost:5173).

## Workflow
1. Upload an MP4/MOV/WebM.
2. Analyze to detect quiet sections and transcribe speech.
3. Review the proposed kept ranges. The MVP removes silence; it does not understand story relevance.
4. Render the edited MP4.

## Editing tools & AI agent
- **Interactive timeline** — drag clip edges to trim, click or drag the track to scrub the preview, and split the clip at the playhead. Removed regions show as hatched gaps.
- **Filler word removal** — Whisper word timestamps detect fillers (`um`, `uh`, `erm`, `kwan`, `you know`, …); one click subtracts them from the keep segments.
- **Captions** — download `.srt` / `.vtt` from the transcript, or enable **Burn captions into video**: the app renders each cue as a styled PNG and FFmpeg overlays it at the remapped (post-cut) time, so it works even on FFmpeg builds without libass/drawtext.
- **AI agent** — the `AI AGENT` button opens a local chat agent (no API key, no cloud). It understands English and Tagalog, chains steps with automatic prerequisites, and shows a live step checklist. Examples:
  - `analyze the video` / `analyze, remove fillers, then render with captions`
  - `i-render mo na may captions` / `tanggalin ang filler words` / `ibalik ang buong video`
  - `download srt` / `download vtt` / `status` / `help` / `tulong`
- API additions: `GET /api/captions/{file_id}?format=srt|vtt`; `POST /api/analyze/{file_id}` also returns `fillers`; `POST /api/render` accepts `captions: [{start, end, png}]` (base64 PNG data URLs) for burn-in.

## Worker bots & social posting
- **WORKPLACE panel** (right side, `WORKERS` button) — bot roster with roles: **Editor** (analyze, remove fillers), **Renderer** (render MP4 / render + captions), **Poster** (queue last render, post now). Add or remove bots freely; roster and toggles persist in localStorage.
- **Auto pipeline** (default ON): upload → editor bot analyzes + removes fillers → renderer bot renders → poster bot queues the export. Every step is also assignable manually per bot.
- **Poster Desk** — connections for **Facebook Page, YouTube, TikTok, Instagram Reels**. Tokens are stored only in `backend/data/connections.json` and shown masked in the UI. The post queue requires a per-job **Post now** click unless **Auto-post** is explicitly enabled (default OFF, because posting publishes publicly).
- Instagram Reels needs a `public_base_url`: the Graph API fetches the video from a public URL, it cannot receive a binary upload from a local server.
- API: `GET/POST/DELETE /api/connections`, `POST /api/queue`, `GET/DELETE /api/posts`, `POST /api/post {job_id, connection_id}`. Without valid tokens a post fails with the platform's own error message in the job detail.

## Premiere-style tracks, transitions, mixer & titles
- **Multi-track timeline** — V1 (video clips), T1 (titles), A1 (original audio), A2 (music bed) with a shared playhead; drag clip edges, scrub, split.
- **Transitions per junction** — Cut, Crossfade, Dip to Black, Wipe Left, Slide Left, Dissolve, Circle Open, with duration; rendered with `xfade`/`acrossfade` (clips joined by cuts concat into blocks first). Transitions auto-clamp to half of the shorter neighbor clip.
- **Audio mixer** — load a music bed (loops to fill the edit), music volume, fade in/out, start offset, and mute-original; mixed with `amix` (or music-only / silence when muted).
- **Text / titles editor** — text, font (DM Sans, DM Mono, Inter, Georgia, Impact, Courier New), color, size, position, IN/OUT; burned in as timed PNG overlays; T1 blocks select the title for editing.
- **Media bin** — import many videos at once (multi-select or multi-drop), switch between clips; each clip keeps its own analysis cache.
- **New bots** — Transitions Bot, Audio Bot, Text Bot, each logging what it detected (`👁 …`) before acting.
- **Auto pipeline with review gate** — on upload: Editor (analyze + fillers) → Transitions → Audio → Text → **review checkpoint** (Approve & continue / Cancel, or enable Auto-approve) → Renderer → Poster queue. Posting still needs Post now / Auto-post.
- **Virtual workplace** — animated office floor at the top: one desk, monitor and bot per worker; typing/flicker while working, ✓/! screens when done/error, and a courier walking the floor.
- API additions: `POST /api/audio` + `GET /api/audio/{id}`; `POST /api/render` also accepts `transitions[]`, `audio{}`, `titles[]`. JSON stores use atomic writes + a lock against concurrent requests.

## Notes / limitations
- This is a working starter MVP, not a Premiere/CapCut replacement.
- Silence detection uses FFmpeg `silencedetect`. Speech transcription uses Whisper.
- Rendering keeps the detected non-silent ranges and concatenates them. A small padding is applied around speech/noise to reduce clipped words.
- Large files and high-resolution exports need disk space and time. The upload is stored under `backend/data`.
- This version processes one video at a time per browser session and does not yet provide multi-track editing, GPU acceleration, cloud storage, or user accounts.
- Only upload media you own or have permission to edit.

## Pro timeline (CapCut/Premiere-style)
- Replaced the custom timeline with the MIT-licensed `@xzdarcy/react-timeline-editor` (from GitHub/npm) wrapped in `src/ProTimeline.jsx`: multi-row sequence editor (V1 clips, T1 titles, A1 waveform, A2 music) with **drag-to-reorder clips, drag-edge trim, split at playhead, zoom, grid snap, drag assist lines, cursor sync** with the preview.
- Two views: **Sequence view** (ripple-compressed, CapCut-style) and **Source view** (gaps visible) via the Ripple toggle.
- **Clip effects** (Premiere-style): per-clip brightness / contrast / saturation / blur sliders, rendered with FFmpeg `eq`/`gblur`.
- **Auto-cut fix**: adaptive silence sensitivity — if the default -35 dB pass finds no silence (room tone), it automatically retries at -30 dB/0.3 s (aggressive) and switches the preset; the preview now **skips removed silence during playback** so cuts are audible immediately.

## App shell: Editing / Workplace / Workflow tabs
- Top nav tabs switch views; every tab is clickable and opens its view (like the 24/7 Bots reference canvas).
- **Editing** — the full editor (import/bin, preview + transport, pro timeline, effects, silence inspector, mixer, titles, generate).
- **Workplace** — the isometric 3D office plus the full workers panel (roster, add-bot, toggles, review gate, Poster Desk).
- **Workflow** — node canvas (`src/Workflow.jsx`): dotted background, bot cards with avatars and dashed pipeline links (Input → Editor → Transitions → Audio → Text → Renderer → Poster, Generator → Input). **Click any node to open its panel** with its actions, live log, media list (Input), render/download (Renderer), connections + queue (Poster), and the review checkpoint. Below: **Bot log — live updates** feed aggregated from all bots.

## Pro editor layout + extra pro features
- **Editing layout gaya ng ibang editing software**: preview sa kaliwa (kasama ang transport), **maliit na import strip** + horizontal media bin, **tabbed inspector sa kanan** (Silence / Effects / Audio / Text / PiP / Generate), at **malaking working area sa baba** (stats, pro timeline, clip rows, export tools).
- **Speed per clip**: 0.5x / 1x / 2x / 4x (Effects tab) — `setpts`/`atempo` sa render; sequence math, captions remap, at timeline placements ay speed-aware.
- **PiP / overlay track (V2)**: Add PiP clip mula sa bin; scale, opacity, IN/OUT, at **motion keyframes (From X/Y → To X/Y)** na linear-interpolated sa render (`overlay` x/y expressions). Drag/trim ang V2 blocks sa timeline.
- **Undo/Redo**: toolbar buttons + Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y (50-step history ng segments/titles/overlays/transitions).
- **Shortcuts**: Space = play/pause, S = split at playhead, Delete = remove selected clip/title.
- **Export presets**: Quality (CRF 18/20/23) + Resolution (Source/720p/1080p).

## Network / WiFi access (web-based)
- Frontend: `npm run dev` (Vite, `host: true`, `allowedHosts: true`) → reachable at `http://localhost:5173`, `http://<LAN-IP>:5173`, or `http://mharvinvirtualstudio.com:5173` after running `scripts/enable-hostname.sh` (adds a `/etc/hosts` entry; needs sudo).
- Backend: `.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000` with `/opt/homebrew/bin` on PATH (FFmpeg). CORS allows localhost, private RFC1918 ranges, and `mharvinvirtualstudio.com` on any port.
- The frontend API base is dynamic (`location.hostname:8000`), so the same build works from localhost, LAN IP, or the custom hostname — no code change per device.
- Other WiFi devices: open `http://<Mac-LAN-IP>:5173` (e.g. `http://192.168.1.236:5173`), or add `<LAN-IP> mharvinvirtualstudio.com` to their hosts file.
- Security note: binding 0.0.0.0 exposes the editor and its local token store to everyone on the LAN/WiFi. Use only on trusted networks; social tokens stay in `backend/data/connections.json` on this Mac.

## HTTPS
- Both servers now serve **HTTPS** with a local CA (`certs/ca.pem`) + leaf cert (`certs/server.pem`) whose SANs cover `localhost`, `127.0.0.1`, `::1`, the LAN IP, and `mharvinvirtualstudio.com`.
- Frontend: `vite.config.js` reads `certs/server.key`/`server.pem` for `server.https` and `preview.https`.
- Backend: `uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 --ssl-keyfile ../certs/server.key --ssl-certfile ../certs/server.pem` (with `/opt/homebrew/bin` on PATH).
- The CA is trusted in this Mac's **login keychain** (no sudo needed) → `https://localhost:5173` and `https://<LAN-IP>:5173` open without warnings here. CORS accepts `https://` origins too.
- Other WiFi devices: run `scripts/share-ca.sh` (copies the CA to Desktop), share/install it (macOS Keychain, iOS profile + trust toggle, Windows Trusted Root, Android CA install). Until then browsers show a one-time warning you can bypass.
- URLs: `https://localhost:5173`, `https://192.168.1.236:5173`, `https://mharvinvirtualstudio.com:5173` (after `scripts/enable-hostname.sh`). API follows the page protocol automatically (`https://<host>:8000`).
- Regenerate certs before expiry (leaf 825 days, CA 10 years): rerun the openssl commands in git history or ask the assistant; restart both servers after.
