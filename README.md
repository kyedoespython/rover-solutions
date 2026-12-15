<div align="center">
  <img src="display/src/assets/icons/festre_logo_black_white.svg" width="88" height="88" alt="Festre logo" />
  <h1>Festre</h1>
  <p><strong>Ask your data questions out loud.</strong></p>
  <p>Voice capture, private storage, and transcription, built by <strong>Rover Solutions</strong>.</p>
</div>

<p align="center">
  <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img alt="Flask 3.1" src="https://img.shields.io/badge/Flask-3.1-000000?style=for-the-badge&logo=flask&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" />
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" />
  <img alt="Redis" src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" />
  <img alt="Proprietary" src="https://img.shields.io/badge/License-Proprietary-red?style=for-the-badge" />
</p>

> **Proprietary software — all rights reserved.** This repository does not grant a license. You may not copy, modify, distribute, sublicense, or reuse any part of this code without prior written permission from Rover Solutions. See [License](#license).

---

## Overview

Festre is a voice-first workspace for working with spoken data questions. Record a question in the browser with the microphone toggle, keep every recording in a private library, turn it into text with Whisper transcription, plug reusable Build markdown instructions into transcripts to run AI actions, and track those actions in World.

The guiding principle is simple: **your audio and its transcript stay in one place, and private files are only ever exposed through short-lived signed links.**

Festre is designed for analysts, founders, and teams who want to capture questions by voice without switching tools. It is a proprietary product built by **Rover Solutions**.

The platform foundation — accounts, authentication, contact, notes, settings, and the React application shell — is implemented today, along with voice capture, private storage, signed playback, Whisper transcription, Build AI instructions, World action tracking, and in-workspace Notes. Home is a landing hero with a **Begin your journey** button that opens the Tools workspace page, where Festre Voice, Transcribe, Build, and Notes share one full-viewport white workspace.

## Why Festre

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>Voice-first</h3>
      <p>Ask questions the way you naturally think. Tap the microphone toggle to record in the browser, then transcribe it with Whisper.</p>
    </td>
    <td width="33%" valign="top">
      <h3>Private by default</h3>
      <p>Recordings live in a private bucket and play back through short-lived signed links, never permanent public URLs.</p>
    </td>
    <td width="33%" valign="top">
      <h3>One workspace</h3>
      <p>Record, review, and transcribe every voice note without switching between tools.</p>
    </td>
  </tr>
</table>

## Features

<table>
  <tr>
    <th align="left">Capability</th>
    <th align="left">What it does</th>
    <th align="left">Status</th>
  </tr>
  <tr>
    <td><strong>Voice capture</strong></td>
    <td>Tap the microphone icon to start and stop recording; the icon grows and turns blue while recording. Recordings are compressed to mono 16 kHz MP3 with FFmpeg and saved to the private library. There is no audio file uploader in the UI.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Private audio storage</strong></td>
    <td>Recordings live in a private Supabase bucket and play through short-lived signed URLs; the free allowance is 50 MB per account.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Whisper transcription</strong></td>
    <td>Transcribe a live recording or any saved recording with Groq's <code>whisper-large-v3-turbo</code>.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Saved recording library</strong></td>
    <td>List, play, rename, describe, and delete saved recordings, with storage usage shown in the voice panel.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Transcribe workspace</strong></td>
    <td>Sync the latest recording, pick any saved recording from a title list, transcribe it on demand, keep transcripts in the browser, connect a Build markdown file, and run a connected AI action.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Build</strong></td>
    <td>Create, edit, and delete reusable markdown instruction files per account. Connect a file to a transcription and run it through Groq to produce an AI result, tracked in World.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>World</strong></td>
    <td>Signed-in dashboard at <code>/world</code> showing running, completed, and failed AI actions, duration stats, and a seaborn bar chart of task times.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Notes</strong></td>
    <td>Create, edit, and delete private notes in the full-size workspace Notes editor (no separate page), backed by the Supabase <code>notes</code> and <code>note_data</code> tables.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Accounts and access</strong></td>
    <td>Email and password accounts, email verification codes, password and email changes, session management, and logout.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Contact</strong></td>
    <td>A built-in contact form that stores enquiries for the team.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Responsive interface</strong></td>
    <td>A React single-page app that adapts across desktop and mobile widths. The Tools page fills the viewport without page scrolling and switches between one active tool at a time.</td>
    <td>✅ Live</td>
  </tr>
</table>

## Integrations

<table>
  <tr>
    <th align="left">Integration</th>
    <th align="left">Role</th>
    <th align="left">Status</th>
  </tr>
  <tr>
    <td><strong>Supabase Postgres + PostgREST</strong></td>
    <td>Accounts, authentication records, contact enquiries, notes and note timestamps, Build files, World actions, login/signup tracking, and <code>Festre Voice</code> rows.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Supabase Storage</strong></td>
    <td>Private <code>Festre Audio Files</code> bucket with signed playback URLs.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Redis</strong></td>
    <td>Server-side sessions and rate-limit counters. Required in production; optional locally.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Resend</strong></td>
    <td>Transactional email delivery for account verification codes.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Groq API</strong></td>
    <td>Speech-to-text transcription with <code>whisper-large-v3-turbo</code> and Build AI actions with <code>openai/gpt-oss-120b</code>.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Render</strong></td>
    <td>Managed production hosting target for the Flask service.</td>
    <td>✅ Deployment target</td>
  </tr>
  <tr>
    <td><strong>Docker + Gunicorn</strong></td>
    <td>Reproducible multi-stage image and production WSGI serving.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>React + Vite + Tailwind</strong></td>
    <td>Typed SPA, fast development server, and utility-first styling.</td>
    <td>✅ Live</td>
  </tr>
</table>

## Tech stack

<table>
  <tr>
    <th align="left">Layer</th>
    <th align="left">Tools</th>
  </tr>
  <tr>
    <td><strong>Frontend</strong></td>
    <td>React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · React Router 7 · oxlint</td>
  </tr>
  <tr>
    <td><strong>Backend</strong></td>
    <td>Python 3.12 · Flask 3.1 · Flask-Login · Flask-WTF · Flask-Session · Flask-Limiter</td>
  </tr>
  <tr>
    <td><strong>Data and auth</strong></td>
    <td>Supabase (Postgres + PostgREST + Storage) · Redis</td>
  </tr>
  <tr>
    <td><strong>Email</strong></td>
    <td>Resend</td>
  </tr>
  <tr>
    <td><strong>Speech & AI</strong></td>
    <td>Groq Whisper (<code>whisper-large-v3-turbo</code>) · Groq chat (<code>openai/gpt-oss-120b</code>) · FFmpeg compression</td>
  </tr>
  <tr>
    <td><strong>Charts</strong></td>
    <td>Matplotlib · seaborn (server-rendered World PNG chart)</td>
  </tr>
  <tr>
    <td><strong>Deployment</strong></td>
    <td>Docker · Gunicorn · Render</td>
  </tr>
</table>

<details>
  <summary><strong>Built-in protections</strong></summary>
  <br />
  <ul>
    <li>CSRF tokens on every mutating request.</li>
    <li>Rate limiting on signup, login, contact, auth-code, voice, notes, Build, and World chart endpoints.</li>
    <li>Hashed passwords and hashed IP storage.</li>
    <li>Short-lived, single-use email verification codes.</li>
    <li>A single gitignored <code>.env</code> file for all local secrets.</li>
  </ul>
</details>

## Architecture

```text
Browser (React + Vite + Tailwind)
        │
        │  JSON over /api/*  ·  CSRF token
        ▼
Flask application (Gunicorn in production)
        ├── Supabase PostgREST ──▶ Postgres (accounts, authentication, contact, notes, build_files, world_actions, Festre Voice)
        ├── Supabase Storage ────▶ private Festre Audio Files bucket (signed URLs)
        ├── Redis ───────────────▶ server-side sessions + rate limits
        ├── Resend / SMTP ───────▶ verification-code email
        ├── Groq API ────────────▶ Whisper transcription + Build AI actions
        └── Matplotlib + seaborn ▶ World duration bar chart (PNG)
```

Voice flow on the same backend:

```text
Microphone recording ──▶ FFmpeg compression ──▶ private Supabase bucket ──▶ signed URL playback
                                                     │
                                                     └──▶ Groq Whisper ──▶ transcript in the browser
```

Build action flow:

```text
Transcript + Build markdown ──▶ Groq chat (Build action) ──▶ output + timing
                                                    │
                                                    └──▶ world_actions ──▶ World dashboard + duration chart
```

## Pages

<table>
  <tr>
    <th align="left">Route</th>
    <th align="left">Purpose</th>
  </tr>
  <tr><td><code>/</code></td><td>Landing page with the “The future of data analysis inside a single platform” heading and a <strong>Begin your journey</strong> button</td></tr>
  <tr><td><code>/tools</code></td><td>Full-viewport Tools workspace switching between Festre Voice, Transcribe, Build, and Notes (<code>/festre</code> is kept as an alias)</td></tr>
  <tr><td><code>/contact</code></td><td>Standalone contact page with the message form</td></tr>
  <tr><td><code>/help</code></td><td>Sectioned Help guide covering the tools, World dashboard, and account pages</td></tr>
  <tr><td><code>/login</code></td><td>Sign in to an existing account</td></tr>
  <tr><td><code>/signup</code></td><td>Create a new account</td></tr>
  <tr><td><code>/auth</code></td><td>Account page, verification codes, and logout</td></tr>
  <tr><td><code>/settings</code></td><td>Theme, password change, email change, verification, and logout</td></tr>
  <tr><td><code>/world</code></td><td>Signed-in live AI action dashboard with duration stats and a seaborn bar chart</td></tr>
</table>

## Tools workspace

The `/tools` workspace fills the viewport beneath the top navigation. The page
itself never scrolls: the white workspace takes the full remaining height, with
the Festre sidebar pinned to the far left and the active tool filling the space
to its right. The logo and **Festre** wordmark sit above the tool links, and
there are no underlines or divider lines between the sidebar and the main UI.

The sidebar switches between **Festre Voice**, **Transcribe**, **Build**, and
**Notes**, showing one active tool at a time. If a tool's content is taller than
the viewport, it scrolls inside its own panel while the page layout stays fixed.

## Festre Voice

The voice panel records in the browser with a microphone toggle. There is no
audio file upload feature in the UI.

- **Microphone toggle:** press the microphone icon to start recording and press
  it again to stop. The icon grows and changes from black to blue while
  recording.
- **Recording actions:** Stop, Play/Pause, Download `.wav`, Save, Transcribe,
  and Delete/Discard live in a top bar inside the voice UI. Finishing a
  recording saves it automatically; the name and description fields update the
  saved metadata.
- **Saving/compression:** recorded audio is sent to `/api/voice/upload`, where
  FFmpeg re-encodes it to mono 16 kHz MP3 at 48 kbps before storage. If FFmpeg is
  unavailable the original recording is stored unchanged. The endpoint accepts
  the recorder's `.wav`/`.mp3` payload (`AUDIO_UPLOAD_FORMATS` in
  `compression_route.py`); this is not exposed as a file picker.
- **Transcription:** Groq's `whisper-large-v3-turbo`, using `GROQ_API_KEY_WHISPER` (or `GROQ_API_KEY`).
- **Storage:** files go to the private `Festre Audio Files` bucket under `<user_id>/`, and the object path is written to `Festre Voice.voice_file_path` with an `uploaded_at` timestamp.
- **Playback:** the bucket is private, so the API returns short-lived signed URLs (`VOICE_SIGNED_URL_TTL_SECONDS`, default 3600) instead of permanent links. The saved-recordings list refreshes an expired link through the `/url` endpoint.
- **Saved recordings:** the panel lists the account's recordings newest first, with playback, inline rename/description editing, and deletion of both the row and stored object.
- **Free allowance:** 50 MB per account (`VOICE_STORAGE_QUOTA_MB`). The panel shows used/free MB and a usage bar.
- **Rate limits:** 10 saves per day per account, and 10 transcriptions per minute.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/voice/upload` | POST | Signed in · 10/day · internal recorder save endpoint (`.wav` / `.mp3`) · compresses, stores, returns a signed URL |
| `/api/voice/storage` | GET | Signed in · used and quota in MB |
| `/api/voice/transcribe` | POST | Signed in · 10/min |
| `/api/voice/recordings` | GET | Signed in · the account's rows, newest first, with signed URLs |
| `/api/voice/recordings/<id>/url` | GET | Signed in · a fresh signed URL for one recording |
| `/api/voice/recordings/<id>` | PATCH | Signed in · updates `voice_title` and `voice_description` |
| `/api/voice/recordings/<id>` | DELETE | Signed in · deletes the row and stored object |
| `/api/compression/audio` | POST | Signed in · 10/min · `.wav` / `.mp3` → compressed MP3 download |

The FFmpeg helpers live in
`main/src/routes/compression/compression_route.py`; the Voice route imports
them instead of keeping its own copy.

The `Festre Voice` table needs the service-role grant
(`grant select, insert, update, delete on public."Festre Voice" to service_role;`),
and the `Festre Audio Files` bucket must stay **private** for signed URLs to be
the only way in.

## Transcribe

The **Transcribe** tool lives alongside Festre Voice in the Tools workspace. It
syncs the latest saved `Festre Voice` recording, lists every recording by title,
and lets the account run Whisper on any of them on demand.

- **Sync latest:** refreshes the recording list, selects the newest recording,
  and publishes `festre:recordings-changed` updates from the voice panel.
- **Recording picker:** a title select plus a card list of saved recordings;
  selecting a card or an option keeps the other in sync.
- **Fresh audio:** audio is loaded through its short-lived signed URL, and a
  fresh link is requested automatically if the old one has expired.
- **Transcripts:** results from Groq's `whisper-large-v3-turbo` are stored in
  browser `localStorage` (keyed per account) rather than the database. Each
  transcript sits in its own box with a black outline and a 5px radius, with the
  transcription text visible inside.
- **Toolbar:** a vertical toolbar sits outside the right edge of each transcript
  box to run its connected Build, copy the text, or remove the transcript.
- **Build connection:** the connection icon inside a transcript box (or on a
  Build card) plugs a Build markdown file into that transcript. Running the
  action sends the transcript and markdown to `/api/build/run`, shows the AI
  result in the transcript box, and records timing in World.
- **Build boxes:** the account's Build markdown files are listed alongside the
  transcripts in their own outlined boxes, so a markdown instruction can be
  plugged into a transcription without leaving Transcribe.
- **Rate limit:** 10 transcriptions per minute per account via
  `POST /api/voice/transcribe`; Build runs are limited to 10 per minute.

## Build

The **Build** section stores named markdown instruction files per account in the
Supabase `build_files` table. Each file has a name, optional description, and
markdown instruction; include `{{transcription}}` in the markdown to place the
transcript exactly, otherwise the transcript is appended under a
`Transcription:` heading.

- **Layout:** the Build tool follows the same full-height split layout as Notes:
  a saved-files list on the left, and a full-size editor on the right with the
  name and description above a large markdown writing area.

- **CRUD:** create, edit, and delete Build files with a 100-file cap per account.
- **AI actions:** a connected Build runs through Groq's chat API using
  `BUILD_MODEL` (default `openai/gpt-oss-120b`) and a key from
  `GROQ_API_KEY_AI`, falling back to `GROQ_API_KEY_OSS` then `GROQ_API_KEY`.
- **Tracking:** every run starts and finishes a World action with its duration
  and error status.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/build` | GET | Signed in · lists the account's Build files |
| `/api/build` | POST | Signed in · 30/min · create a Build file |
| `/api/build/<id>` | PATCH | Signed in · 30/min · update a Build file |
| `/api/build/<id>` | DELETE | Signed in · 30/min · delete a Build file |
| `/api/build/run` | POST | Signed in · 10/min · run a Build against a transcript |

## Notes

The **Notes** tool fills the workspace height with a saved-notes list on the
left and a full-size editor on the right. The editor is sectioned into a title
and description area at the top, a **Save as empty note** action that creates the
note before any body text is written, and a long-form writing area that fills
the rest of the right side. Notes can be up to 50,000 characters.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/notes` | GET | Signed in · list the account's notes |
| `/api/notes` | POST | Signed in · 30/min · create a note (`title` required) |
| `/api/notes/<id>` | PATCH | Signed in · 30/min · update a note |
| `/api/notes/<id>` | DELETE | Signed in · 30/min · delete a note |

## World

The **World** page at `/world` is linked from the top navigation for signed-in
users. It polls recent AI actions every 3 seconds and shows running, completed,
and failed counts, average duration, live running action timers, recent action
history, and a seaborn bar chart of task durations rendered as a PNG.

- **Storage:** actions are written best-effort to the Supabase `world_actions`
  table. If the table is unavailable, a small in-process memory fallback keeps
  the page usable locally (limited to the current worker process).
- **Chart:** `/api/world/chart.png` renders the duration chart with Matplotlib +
  seaborn; the chart endpoint is rate-limited to 120 requests/minute.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/world/actions` | GET | Signed in · recent AI actions for the account (`limit`, max 100) |
| `/api/world/chart.png` | GET | Signed in · 120/min · PNG duration bar chart |

**Frontend:** `display/src/pages/tools/ToolsPage.tsx` lays out the full-viewport tool switcher,
`display/src/components/voice/VoicePanel.tsx` renders Festre Voice,
`display/src/components/voice/TranscribePanel.tsx` renders Transcribe,
`display/src/components/build/BuildPanel.tsx` renders Build,
`display/src/components/notes/NotesPanel.tsx` renders Notes, and
`display/src/pages/world/WorldPage.tsx` renders World. Shared recording helpers
live in `display/src/components/voice/recordingData.ts`.

## Getting started

### Prerequisites

- Python 3.12+
- Node.js 22+
- A Supabase project
- A Resend API key or SMTP server credentials for email delivery
- Redis (optional locally; required in production)
- FFmpeg (recordings are compressed with it; `winget install Gyan.FFmpeg` on Windows)

### Install

```bash
git clone https://github.com/<your-username>/rover-solutions.git
cd rover-solutions

python -m venv venv
# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
cd display && npm install && cd ..
```

### Configure

Create a single `.env` file at the repository root. It is gitignored and must never be committed. See [Environment variables](#environment-variables) for the full list.

### Run

```bash
make start
```

This starts both development servers and stops them together with `Ctrl+C`:

- React app: <http://localhost:5173>
- Flask API: <http://127.0.0.1:5000>

You can also run them separately:

```bash
# Terminal 1 - backend
flask --app main run --host=127.0.0.1 --port=5000 --debug

# Terminal 2 - frontend
cd display
npm run dev
```

Vite proxies `/api` requests to Flask. To build the production bundle:

```bash
cd display
npm run build
```

## Environment variables

<details>
  <summary><strong>Required and optional values</strong></summary>
  <br />
  <table>
    <tr>
      <th align="left">Variable</th>
      <th align="left">Purpose</th>
    </tr>
    <tr><td><code>APP_ENV</code></td><td><code>development</code>, <code>testing</code>, or <code>production</code>.</td></tr>
    <tr><td><code>SECRET_KEY</code></td><td>Signs session cookies and CSRF tokens.</td></tr>
    <tr><td><code>REDIS_URL</code></td><td>Redis connection used for sessions and rate limits.</td></tr>
    <tr><td><code>SESSION_TYPE</code></td><td>Session backend; use <code>redis</code> in production.</td></tr>
    <tr><td><code>SESSION_PERMANENT</code></td><td>Whether sessions persist across browser restarts.</td></tr>
    <tr><td><code>SESSION_USE_SIGNER</code></td><td>Signs session identifiers before storage.</td></tr>
    <tr><td><code>SUPABASE_URL</code></td><td>Supabase project URL.</td></tr>
    <tr><td><code>SUPABASE_SECRET_KEY</code></td><td>Server-only key used by the backend for database access.</td></tr>
    <tr><td><code>SUPABASE_PUBLISHABLE_KEY</code></td><td>Optional fallback key for local setups.</td></tr>
    <tr><td><code>RESEND_API_KEY</code></td><td>Sends verification-code emails (used when SMTP is not configured).</td></tr>
    <tr><td><code>AUTH_EMAIL_FROM</code></td><td>From address for auth-code emails. Defaults to <code>SMTP_USER</code>, then the verified <code>Festre &lt;no-reply@rover-solutions.com&gt;</code> sender.</td></tr>
    <tr><td><code>SMTP_HOST</code></td><td>Optional SMTP relay (e.g. <code>smtp-relay.brevo.com</code>, <code>smtp.gmail.com</code>). When set, auth emails go through SMTP instead of Resend and can reach any recipient.</td></tr>
    <tr><td><code>SMTP_PORT</code></td><td>SMTP port; defaults to <code>587</code> (STARTTLS).</td></tr>
    <tr><td><code>SMTP_USER</code> / <code>SMTP_PASSWORD</code></td><td>SMTP login. <code>SMTP_USER</code> also becomes the default From address.</td></tr>
    <tr><td><code>SMTP_USE_TLS</code></td><td>Use STARTTLS; defaults to <code>true</code>.</td></tr>
    <tr><td><code>GROQ_API_KEY_WHISPER</code></td><td>Groq key used by Whisper transcription.</td></tr>
    <tr><td><code>GROQ_API_KEY_AI</code></td><td>Groq key used by Build AI actions; falls back to <code>GROQ_API_KEY_OSS</code>, then <code>GROQ_API_KEY</code>.</td></tr>
    <tr><td><code>BUILD_MODEL</code></td><td>Groq chat model for Build actions; defaults to <code>openai/gpt-oss-120b</code>.</td></tr>
    <tr><td><code>BUILD_FALLBACK_MODEL</code></td><td>Fallback Groq chat model for Build actions; defaults to <code>BUILD_MODEL</code>.</td></tr>
    <tr><td><code>WHISPER_LANGUAGE</code></td><td>Optional transcription language; defaults to <code>en</code>.</td></tr>
    <tr><td><code>VOICE_STORAGE_QUOTA_MB</code></td><td>Free voice storage per account, in MB; defaults to <code>50</code>.</td></tr>
    <tr><td><code>VOICE_SIGNED_URL_TTL_SECONDS</code></td><td>Lifetime of voice playback links, in seconds; defaults to <code>3600</code>.</td></tr>
    <tr><td><code>TRUSTED_HOSTS</code></td><td>Optional comma-separated Host-header allowlist.</td></tr>
    <tr><td><code>ROVER_DOMAIN</code></td><td>Public domain used by deployment tooling.</td></tr>
  </table>
</details>

## Project structure

```text
rover-solutions/
├── display/                 React + TypeScript single-page app
│   ├── public/              Static assets and favicon
│   └── src/
│       ├── assets/          Icons and imagery
│       ├── components/      Navigation, voice, build, notes, contact, and shared UI
│       ├── contexts/        Auth, theme, and flash-message providers
│       ├── lib/             Typed API client and theme helpers
│       └── pages/           Home, Tools, Contact, login, signup, auth, settings, world
├── main/
│   ├── __init__.py          Flask app factory and blueprint registration
│   ├── extensions.py        Login, sessions, CSRF, rate limits, Supabase
│   └── src/
│       ├── models/          Account model
│       ├── services/        Account, email, world action, and external-service logic
│       └── routes/          JSON API blueprints (auth, voice, notes, build, world, etc.) and SPA serving
├── dev.py                   Runs Flask and Vite together
├── config.py                Environment-based configuration
├── Dockerfile               Multi-stage frontend + backend image
├── docker-compose.yml       App and Redis services
├── Makefile                 Development and build shortcuts
└── README.md
```

## Database

<details>
  <summary><strong>Supabase tables</strong></summary>
  <br />
  <table>
    <tr>
      <th align="left">Table</th>
      <th align="left">Columns</th>
    </tr>
    <tr>
      <td><code>accounts</code></td>
      <td><code>user_id</code>, <code>account_email</code>, <code>account_username</code>, <code>account_password</code>, <code>account_created_at</code></td>
    </tr>
    <tr>
      <td><code>authentication</code></td>
      <td><code>auth_id</code>, <code>user_id</code>, <code>authenticated</code>, <code>authenticated_at</code>, <code>authentication_code</code>, <code>auth_code_created_at</code>, <code>auth_code_expires_at</code>, <code>auth_code_expired</code></td>
    </tr>
    <tr>
      <td><code>contact</code></td>
      <td><code>contact_id</code>, <code>contact_subject</code>, <code>contact_message</code>, <code>contact_email</code>, <code>user_id</code>, <code>contact_created_at</code></td>
    </tr>
    <tr>
      <td><code>ip</code>, <code>account_ip_addresses</code></td>
      <td><code>ip_id</code>, <code>ip_address</code> / <code>ip_id</code>, <code>user_id</code>, <code>last_seen_at</code></td>
    </tr>
    <tr>
      <td><code>logins</code></td>
      <td><code>login_id</code>, <code>user_id</code>, <code>logged_in_at</code>, <code>login_attempts</code></td>
    </tr>
    <tr>
      <td><code>signups</code></td>
      <td><code>signup_id</code>, <code>user_id</code>, <code>signed_up_at</code>, <code>signup_attempts</code>, <code>successful_signup</code></td>
    </tr>
    <tr>
      <td><code>notes</code>, <code>note_data</code></td>
      <td><code>note_id</code>, <code>user_id</code>, <code>note_author</code>, <code>note_title</code>, <code>note_description</code>, <code>note_content</code>, <code>note_data</code> / <code>note_id</code>, <code>note_created_at</code>, <code>note_edited_at</code></td>
    </tr>
    <tr>
      <td><code>build_files</code></td>
      <td><code>build_id</code>, <code>user_id</code>, <code>build_name</code>, <code>build_description</code>, <code>build_markdown</code>, <code>build_created_at</code>, <code>build_updated_at</code></td>
    </tr>
    <tr>
      <td><code>world_actions</code></td>
      <td><code>action_id</code>, <code>user_id</code>, <code>action_name</code>, <code>action_build_id</code>, <code>action_status</code>, <code>action_started_at</code>, <code>action_completed_at</code>, <code>action_duration_ms</code>, <code>action_error</code></td>
    </tr>
    <tr>
      <td><code>Festre Voice</code></td>
      <td><code>voice_id</code>, <code>user_id</code>, <code>voice_author</code>, <code>voice_title</code>, <code>voice_description</code>, <code>voice_file_path</code>, <code>voice_recording_length_seconds</code>, <code>uploaded_at</code></td>
    </tr>
  </table>
</details>

**Build and World tables:** the `build_files` and `world_actions` tables must
exist in Supabase with service-role grants for persistent Build files and World
action history. If `world_actions` is missing, World falls back to an in-process
memory list in development (not shared across Gunicorn workers).

**Database privileges:** the backend uses the secret (`service_role`) key, which
bypasses RLS but still needs explicit table grants. Run this once in the
Supabase SQL Editor (otherwise PostgREST returns `42501 permission denied`):

```sql
grant select, insert, update, delete on public.notes to service_role;
grant select, insert, update, delete on public.note_data to service_role;
grant select, insert, update, delete on public.build_files to service_role;
grant select, insert, update, delete on public.world_actions to service_role;
grant select, insert, update, delete on public."Festre Voice" to service_role;
```

**IP privacy:** Festre never stores raw IP addresses. `ip.ip_address` holds a
keyed HMAC-SHA256 hash (keyed with `SECRET_KEY`) so repeat visits from the same
network can be recognised without keeping the address itself. Logging out
removes the account's links in `account_ip_addresses`.

## Deployment

### Docker

```bash
docker compose up --build
```

The image builds the React bundle in a Node stage, installs the Python runtime in a separate stage, and serves the app with Gunicorn on port `8000`. The container binds to `$PORT` (default `8000`), runs with `APP_ENV=production`, and boots through `wsgi:app`.

### Render

Render runs this project as a **Docker** service — select **Docker** as the runtime/language when creating the service. Render detects the root `Dockerfile` automatically, so no build or start command is needed.

1. Push the repository to GitHub.
2. In Render, choose **New → Web Service** and connect the repository.
3. Set **Language** to **Docker**. Leave the Dockerfile path as `Dockerfile` and the Docker context as the repository root.
4. Create a **Key Value** (Redis-compatible) instance in the same region and copy its **internal** connection string.
5. Add the environment variables below on the web service.
6. Set **Health Check Path** to `/healthz`.
7. Deploy.

| Variable | Value |
|---|---|
| `SECRET_KEY` | Generate a long random value (Render can generate one). |
| `REDIS_URL` | Internal connection string from the Render Key Value instance. |
| `SUPABASE_URL` | Your Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase key (preferred). |
| `SUPABASE_PUBLISHABLE_KEY` | Optional fallback; requires RLS policies for `anon`. |
| `RESEND_API_KEY` | Resend API key for verification emails (when SMTP is not configured). |
| `AUTH_EMAIL_FROM` | From address for verification emails. |
| `SMTP_HOST` | Optional SMTP relay. When set, verification emails use SMTP and can reach any recipient (single-sender providers like Brevo or SendGrid work without a domain). |
| `SMTP_PORT` | SMTP port, default `587`. |
| `SMTP_USER` / `SMTP_PASSWORD` | SMTP credentials; `SMTP_USER` is the default From address. |
| `SMTP_USE_TLS` | STARTTLS toggle, default `true`. |
| `GROQ_API_KEY_WHISPER` | Groq key used by Whisper transcription. |
| `GROQ_API_KEY_AI` | Groq key used by Build AI actions (falls back to `GROQ_API_KEY_OSS`, then `GROQ_API_KEY`). |
| `BUILD_MODEL` | Build chat model; defaults to `openai/gpt-oss-120b`. |
| `BUILD_FALLBACK_MODEL` | Optional Build fallback chat model. |
| `TRUSTED_HOSTS` | Your public hostname(s), including the `*.onrender.com` host, e.g. `festre.onrender.com,www.festre.com`. Leave unset to skip Host-header checks. |
| `APP_ENV` | `production` (already the image default). |

Notes:

- Render injects `PORT`; Gunicorn binds to it automatically.
- TLS terminates at Render's proxy and `ProxyFix` reads `X-Forwarded-*`, so secure session cookies and HSTS work.
- Production refuses to start if `SECRET_KEY`, `REDIS_URL`, `SUPABASE_URL`, or a Supabase key is missing.
- The web service and the Key Value instance must be in the **same region** (both pinned to `frankfurt` in `render.yaml`): the internal `redis://red-...:6379` string only resolves over the private network within a region. On boot, production retries Redis for up to 30 seconds in case the instance is still starting, then fails with the underlying connection error (endpoint only, never credentials).
- `WEB_CONCURRENCY` can override the default of 2 Gunicorn workers.
- Free web instances sleep after inactivity; the Redis-backed sessions survive restarts.

### Bare metal

```bash
APP_ENV=production gunicorn --bind 0.0.0.0:8000 --workers 2 wsgi:app
```

Production mode requires the environment variables above and refuses to start when required values are missing. The application is designed to run behind a managed host such as Render.

## Contributing

This is a proprietary project. Public contributions are not accepted without prior written agreement. For collaboration, partnership, or licensing enquiries, please use the contact form in the app.

## License

**No license. All rights reserved.**

This repository is proprietary software. No permission is granted to copy, modify, merge, publish, distribute, sublicense, or sell any part of this code, in source or compiled form, without prior written permission from Rover Solutions.

The absence of a `LICENSE` file is intentional; default copyright applies. Nothing in this repository grants permission to copy, redistribute, or reuse the code.

© 2026 Rover Solutions. All rights reserved.
