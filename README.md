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

Festre is a voice-first workspace for working with spoken ideas. Record a voice note in the browser, transcribe and summarize it with Whisper and an AI model, save the summary as a reusable markdown pipeline, run Build instructions against transcripts through the API, write private Notes, and build coding projects in Workspace — then track Build runs in World.

Festre keeps saved legacy recordings in a private Supabase Storage bucket and
serves playback through short-lived signed links. Pipeline, Workspace voice
project, and Voice Assistant recordings are sent to Groq for transcription and
are not retained by those flows.

Festre is designed for analysts, founders, and teams who want to capture and act on ideas without switching tools. It is a proprietary product built by **Rover Solutions**.

The platform foundation — accounts, authentication, contact, notes, settings, and the React application shell — is implemented today, along with Festre Pipeline, Build instruction management and its API run endpoint, World action tracking, in-workspace Notes, the coding Workspace, and the optional Voice Assistant. The legacy voice API still provides private audio storage, signed playback, saved recordings, and Whisper transcription. Home is a landing hero with a **Begin your journey** button that opens the Tools workspace page, where Pipelines, Build, Notes, and Workspace share one full-viewport white workspace.

## In this README

- [Features and integrations](#features)
- [Architecture and request flows](#architecture)
- [User-facing feature guides](#tools-workspace): [Pipelines](#festre-pipeline) · [Build](#build) · [Notes](#notes) · [Workspace](#workspace) · [World](#world) · [Voice Assistant](#voice-assistant) · [Accounts](#accounts-and-access) · [Contact](#contact)
- [Getting started](#getting-started) · [Environment variables](#environment-variables) · [Database](#database) · [Deployment](#deployment)
- [Project structure](#project-structure) · [License](#license)

## Why Festre

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>Voice-first</h3>
      <p>Ask questions the way you naturally think. Record in the browser, then transcribe and summarize with Whisper and AI.</p>
    </td>
    <td width="33%" valign="top">
      <h3>Private by default</h3>
      <p>Every project, note, Build file, and pipeline belongs only to your account; legacy recordings play back through short-lived signed links.</p>
    </td>
    <td width="33%" valign="top">
      <h3>One workspace</h3>
      <p>Summarize voice notes, run Build actions, write notes, and code projects without switching between tools.</p>
    </td>
  </tr>
</table>

## Features

Each row links to its full documentation in the matching section below. For a deeper user guide and the future roadmap, see [`Features.md`](Features.md).

<table>
  <tr>
    <th align="left">Capability</th>
    <th align="left">What it does</th>
    <th align="left">Status</th>
  </tr>
  <tr>
    <td><strong><a href="#festre-pipeline">Festre Pipeline</a></strong></td>
    <td>Record a voice note in the browser, send it for Groq Whisper transcription and AI summarization, then save the result as reusable markdown. The separate legacy voice API supports private stored recordings and signed playback URLs.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#build">Build</a></strong></td>
    <td>Create, edit, and delete reusable markdown instruction files per account. An authenticated API endpoint runs a file against a supplied transcript through Groq and records the run in World.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#notes">Notes</a></strong></td>
    <td>Create, edit, and delete private notes in the full-size workspace Notes editor (no separate page), backed by the Supabase <code>notes</code> and <code>note_data</code> tables.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#workspace">Workspace</a></strong></td>
    <td>VS Code-style coding projects at <code>/tools?tool=workspace</code>: create, load, edit, and delete projects; organize nested folders and files; edit full file contents with line numbers and save with Ctrl+S. Backed by the <code>workspace_projects</code> and <code>workspace_files</code> tables with on-demand file loading to keep Supabase storage low.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#world">World</a></strong></td>
    <td>Signed-in dashboard at <code>/world</code> showing Build runs: started, completed, failed, average completion time, currently running actions, and recent history.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#voice-assistant">Voice Assistant</a></strong></td>
    <td>Optional floating robot assistant that records a spoken command, transcribes it with Whisper, and opens an allowed Festre page.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#accounts-and-access">Accounts and access</a></strong></td>
    <td>Email and password accounts, email verification codes, password and email changes, session management, and logout.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#contact">Contact</a></strong></td>
    <td>A built-in contact form that stores enquiries for the team.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#help-and-guidance">Help and guidance</a></strong></td>
    <td>A sectioned Help page (<code>/help</code>) covering the tools, World dashboard, account pages, and getting-started steps.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong><a href="#responsive-interface">Responsive interface</a></strong></td>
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
    <td>Accounts, authentication records, contact enquiries, notes and note timestamps, Build files, Pipeline markdown files, Workspace projects and file trees, World actions, login/signup tracking, and <code>Festre Voice</code> rows.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Supabase Storage</strong></td>
    <td>Private <code>Festre Audio Files</code> bucket with signed playback URLs.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Redis</strong></td>
    <td>Production server-side sessions and rate-limit counters. Required in production; optional locally, where sessions fall back to filesystem storage.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Resend</strong></td>
    <td>Transactional email delivery for account verification codes.</td>
    <td>✅ Live</td>
  </tr>
  <tr>
    <td><strong>Groq API</strong></td>
    <td>Speech-to-text transcription with <code>whisper-large-v3-turbo</code>, plus chat models for Pipeline summaries, Build AI actions, and Voice Assistant routing (default <code>openai/gpt-oss-120b</code>).</td>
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
    <td><strong>Deployment</strong></td>
    <td>Docker · Gunicorn · Render</td>
  </tr>
</table>

<details>
  <summary><strong>Built-in protections</strong></summary>
  <br />
  <ul>
    <li>CSRF tokens on every mutating request.</li>
    <li>Rate limiting on signup, login, contact, auth-code, voice, assistant, notes, Build, Pipeline, Workspace, and World endpoints.</li>
    <li>Per-account ownership checks on every project, file, note, Build, Pipeline, and World query.</li>
    <li>Hashed passwords and hashed IP storage.</li>
    <li>Short-lived, single-use email verification codes.</li>
    <li>Workspace tree listings never return file content; code is sent only when a single file is opened.</li>
    <li>A single gitignored <code>.env</code> file for all local secrets.</li>
  </ul>
</details>

## Architecture

```mermaid
flowchart TD
    Browser["Browser (React + Vite + Tailwind)"] -->|"JSON over /api · CSRF token"| Flask["Flask application (Gunicorn in production)"]
    Flask --> PostgREST["Supabase PostgREST"]
    PostgREST --> Postgres["Postgres (accounts, notes, build_files, pipeline_files, workspace, world_actions, Festre Voice)"]
    Flask --> Storage["Supabase Storage (private Festre Audio Files bucket)"]
    Flask --> Redis["Redis (production sessions + rate limits; filesystem session fallback in development)"]
    Flask --> Email["Resend / SMTP (verification-code email)"]
    Flask --> Groq["Groq API (Whisper and chat-model features)"]
```

Mutating API request and CSRF flow:

```mermaid
flowchart LR
    Browser -->|"GET /api/csrf"| TokenRoute["Flask generates CSRF token"]
    TokenRoute --> Session[("Redis session (filesystem fallback in development)")]
    TokenRoute -->|"token + session cookie"| Browser
    Browser -->|"POST / PATCH / DELETE + X-CSRFToken"| Protect["Flask-WTF validates token"]
    Protect -->|"valid"| Route["API route checks login and ownership"]
    Route --> Data["Supabase or configured service"]
    Protect -->|"invalid or expired"| Error["JSON 400 CSRF error"]
```

Legacy voice storage and transcription flows:

```mermaid
flowchart LR
    Browser -->|"POST /api/voice/upload"| Upload["Flask validates and compresses audio"]
    Upload --> Bucket[("Private Supabase Storage")]
    Upload --> Metadata[("Festre Voice metadata row")]
    Browser -->|"request playback URL"| Signed["Flask returns short-lived signed URL"]
    Signed --> Bucket
    Browser2["Browser audio"] -->|"POST /api/voice/transcribe"| Direct["Flask streams audio to Groq Whisper"]
    Direct --> Transcript["Transcript returned to browser"]
```

Build action and World tracking flow:

```mermaid
flowchart LR
    Client["Build API client"] -->|"POST /api/build/run: build_id + transcript"| Load["Load account-owned Build file"]
    Load --> Start["Create running World action"]
    Start --> Groq["Run Build prompt through Groq"]
    Groq -->|"success"| Complete["Save completed status and timing"]
    Groq -->|"failure"| Failed["Save failed status and timing"]
    Complete --> Actions[("Supabase world_actions")]
    Failed --> Actions
    World["World page"] -->|"poll GET /api/world/actions"| Actions
    Actions --> World
```

Workspace project and file flow:

```mermaid
flowchart LR
    Browser -->|"GET /api/workspace/projects"| Projects["List projects and metadata"]
    Projects --> ProjectDB[("Supabase workspace_projects")]
    Browser -->|"GET /api/workspace/projects/:id"| Tree["Load project details and tree metadata"]
    Tree --> FilesDB[("Supabase workspace_files")]
    Browser -->|"click file: GET /api/workspace/files/:id"| Content["Load one file's content"]
    Content --> Editor["Edit in Workspace"]
    Editor -->|"PATCH /api/workspace/files/:id"| Save["Validate ownership and save"]
    Save --> FilesDB
```

The browser fetch wrapper obtains a CSRF token and retries a mutation once with
a fresh token if Flask rejects the cached token. Sessions use Redis in
production; development falls back to filesystem sessions if Redis is
unavailable. Rotating `SECRET_KEY` invalidates existing sessions and tokens,
and production session cookies require HTTPS.

## Pages

<table>
  <tr>
    <th align="left">Route</th>
    <th align="left">Purpose</th>
  </tr>
  <tr><td><code>/</code></td><td>Landing page with the “The future of data analysis inside a single platform” heading and a <strong>Begin your journey</strong> button</td></tr>
  <tr><td><code>/tools</code></td><td>Full-viewport Tools workspace switching between Pipelines, Build, Notes, and Workspace (<code>/festre</code> is kept as an alias)</td></tr>
  <tr><td><code>/contact</code></td><td>Standalone contact page with the message form</td></tr>
  <tr><td><code>/help</code></td><td>Sectioned Help guide covering the tools, World dashboard, and account pages</td></tr>
  <tr><td><code>/login</code></td><td>Sign in to an existing account</td></tr>
  <tr><td><code>/signup</code></td><td>Create a new account</td></tr>
  <tr><td><code>/auth</code></td><td>Account page, verification codes, and logout</td></tr>
  <tr><td><code>/settings</code></td><td>Theme, password change, email change, verification, and logout</td></tr>
  <tr><td><code>/world</code></td><td>Signed-in Build-run dashboard with started, completed, failed, and average completion stats</td></tr>
</table>

## Tools workspace

The `/tools` workspace fills the viewport beneath the top navigation. The page
itself never scrolls: the white workspace takes the full remaining height, with
the Festre sidebar pinned to the far left and the active tool filling the space
to its right. The logo and **Festre** wordmark sit above the tool links, and
there are no underlines or divider lines between the sidebar and the main UI.

The sidebar switches between **Pipelines**, **Build**, **Notes**, and
**Workspace**, showing one active tool at a time. If a tool's content is taller
than the viewport, it scrolls inside its own panel while the page layout stays
fixed.

## Festre Pipeline

The **Pipelines** workspace combines voice capture, Whisper summaries, and
markdown pipeline files into one section.

- **Recording UI:** a large microphone button starts and stops recording when
  clicked, with a pulsing ring and an animated waveform shown while recording.
  A timer shows the elapsed length.
- **Latest-only browser cache:** the newest recording is stored in IndexedDB
  under a single fixed key; recording again overwrites the previous audio.
- **Summary pipeline:** when a recording stops it is sent to
  `POST /api/pipeline/summarize`, which transcribes it with Groq Whisper
  (`whisper-large-v3-turbo`), determines a short topic from the transcript, and
  summarizes it into markdown with `PIPELINES_MODEL` (falling back to
  `PIPELINES_FALLBACK_MODEL`). Audio is uploaded to the backend and sent to
  Groq for transcription, but the Pipeline flow does not persist the audio.
  The fetched topic and summary are shown in the panel, with the topic
  prefilled as the title of a new markdown file.
- **Pipeline boxes:** saved markdown files are fetched from `pipeline_files`
  and shown in a dedicated **Saved pipelines** section further down the page as
  compact boxes with their data inside.
- **CRUD:** create, read, update, and delete pipeline markdown files through the
  bottom navigation inside the Pipelines panel. Only the title, description,
  and markdown are stored in the database.
- **Live pipeline flow:** the Pipelines panel shows a black-bordered flow of
  action boxes (record voice, Whisper, Groq, the generated action title, and
  save), connected by lines that carry an animated blue flow while an action is
  running. The action title box displays the topic/title produced by Whisper +
  Groq (for example, "Flask Server").

```mermaid
flowchart LR
    Record["Record voice"] --> Cache["IndexedDB (latest-only)"]
    Cache --> Stop["Stop: finalize WAV 16 kHz"]
    Stop -->|"POST /api/pipeline/summarize (audio)"| Flask["Flask API"]
    Flask --> Whisper["Groq Whisper (whisper-large-v3-turbo)"]
    Whisper --> Model["PIPELINES_MODEL summary"]
    Model --> Prefill["Topic + markdown prefilled"]
    Prefill -->|"user saves"| Save["POST /api/pipeline"]
    Save --> DB[("Supabase pipeline_files")]
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/pipeline/summarize` | POST | Signed in - 10/min - Whisper transcript + markdown summary |
| `/api/pipeline` | GET | Signed in - list saved pipeline markdown files |
| `/api/pipeline` | POST | Signed in - 30/min - create a pipeline markdown file |
| `/api/pipeline/<id>` | PATCH | Signed in - 30/min - update a pipeline markdown file |
| `/api/pipeline/<id>` | DELETE | Signed in - 30/min - delete a pipeline markdown file |

**Legacy voice API:** the `/api/voice/*` routes remain available for older
clients; the voice and transcribe panels were removed from the Tools sidebar.
They provide FFmpeg-compressed uploads to the private `Festre Audio Files`
bucket, signed playback URLs, saved recording CRUD, and Whisper transcription.
The `pipeline_files` table is defined in `Supabase Schema/schema.md`.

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

### How it works

1. **Create a Build file** — In the Build tool, create a markdown file with a name
   and optional description. Include `{{transcription}}` anywhere in the markdown
   to place the transcript exactly at that point; otherwise, the transcript is
   appended under a `Transcription:` heading after the markdown content.

2. **Connect to a transcription** — Provide a transcript (from a legacy voice
   recording or another client) together with the Build file id. The transcript
   is merged with the markdown instructions.

3. **Run the AI action** — Call the authenticated `POST /api/build/run` endpoint
   with the Build file id and transcript to send the merged prompt to Groq's
   chat API. The current React Build editor supports file CRUD but does not yet
   call this run endpoint or expose a Run button. The `BUILD_MODEL` environment
   variable (default: `openai/gpt-oss-120b`) determines which model runs, and
   the API key is taken from `GROQ_API_KEY_AI`, falling back to
   `GROQ_API_KEY_OSS`, then `GROQ_API_KEY`.

4. **View results in World** — The action starts a record in the `world_actions`
   Supabase table with `action_status`, `action_started_at`, and
   `action_duration_ms` when complete. The World dashboard (`/world`) polls
   recent Build runs every 3 seconds and shows started/completed/failed counts,
   average completion time, and live running actions.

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

```mermaid
flowchart LR
    Editor["Notes editor"] -->|"GET /api/notes"| List["Load signed-in user's notes"]
    Editor -->|"POST / PATCH / DELETE + CSRF"| Guard["Authenticate and check ownership"]
    List --> NotesDB[("Supabase notes + note_data")]
    Guard --> NotesDB
    NotesDB --> Editor
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/notes` | GET | Signed in · list the account's notes |
| `/api/notes` | POST | Signed in · 30/min · create a note (`title` required) |
| `/api/notes/<id>` | PATCH | Signed in · 30/min · update a note |
| `/api/notes/<id>` | DELETE | Signed in · 30/min · delete a note |

## Workspace

The **Workspace** tool at `/tools?tool=workspace` is a VS Code-style coding
environment for signed-in accounts. The left sidebar lists projects and the
active project's nested folder/file Explorer, and the right side is a full code
editor. Only one modal is used for creating a project, plus confirmation dialogs
for destructive actions and discarding unsaved editor changes; project
switching and project editing happen inline in the sidebar with no popup
windows or success toasts.

- **Projects:** create a project with a name, optional description, and a
  starter template (**Blank**, **Python**, or **Web**), or click **Voice
  project** to describe an idea out loud and have Whisper v3 Turbo + Groq
  generate a stack layout with folders, files, and starter code. Load any saved
  project from the inline sidebar project list, edit its name/description in
  place, or delete it with confirmation. Caps: 50 projects per account,
  120-character names, 500-character descriptions.
- **Voice projects:** the recorder dialog caches only the latest recording in
  browser IndexedDB (separate from the Pipeline cache), lets you replay it, and
  sends it to `POST /api/workspace/projects/from-voice`. The backend transcribes
  it with `whisper-large-v3-turbo`, generates a compact JSON stack layout with
  the Groq chat model (`WORKSPACE_MODEL`, falling back to pipeline model
  settings), validates paths/content/limits, and saves the project so it opens
  immediately in the editor.

```mermaid
flowchart LR
    Record["Record + cache latest audio"] --> Upload["POST /api/workspace/projects/from-voice"]
    Upload --> Whisper["Whisper transcribe (whisper-large-v3-turbo)"]
    Whisper --> Groq["Groq layout (WORKSPACE_MODEL)"]
    Groq --> Save["Insert workspace_projects + workspace_files"]
    Save --> Open["Project opens in the editor"]
```

- **Project and file flow:** project lists and tree loads return metadata only.
  The editor fetches file content when a file is opened, and sends edits back
  through the ownership-checked save endpoint.

```mermaid
flowchart LR
    Browser -->|"GET /api/workspace/projects"| Projects["List owned projects"]
    Projects --> ProjectDB[("workspace_projects")]
    Browser -->|"GET /api/workspace/projects/:id"| Tree["Load project and tree metadata"]
    Tree --> FilesDB[("workspace_files metadata")]
    Browser -->|"open file: GET /api/workspace/files/:id"| Content["Fetch file content"]
    Content --> Editor["Workspace editor"]
    Editor -->|"PATCH /api/workspace/files/:id"| Validate["Check owner, parent, and file"]
    Validate --> Save["Persist file changes"]
    Save --> FilesDB
```

- **Explorer tree:** create files and folders at the project root or inside a
  selected folder, rename inline, expand/collapse nested folders, and delete
  items with confirmation. Folder deletes cascade to their children. Names
  cannot contain slashes or control characters, and duplicate sibling names
  are rejected by a unique database index. Caps: 500 nodes per project.
- **Code editor:** click a file to fetch its content on demand, edit with line
  numbers, a language label, cursor position, character counter, and Tab
  indentation (two spaces), then save with **Save** or **Ctrl/Cmd+S**. Unsaved
  edits are flagged in the status bar and guarded before switching files,
  projects, or closing the page. Caps: 200,000 characters per file, stored with
  LF line endings.
- **Storage model:** `workspace_projects` holds lightweight project rows and
  `workspace_files` stores the tree as an adjacency list (`parent_id`). Folders
  store empty content and no language. Project loads return metadata only;
  `GET /api/workspace/files/<file_id>` is the only route that returns
  `file_content`.
- **Security:** every query is scoped to the signed-in `user_id`; UUID,
  parent-folder ownership, folder-only move targets, and cycle prevention are
  validated server-side, and CSRF protection and rate limits apply to all
  mutations.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/workspace/projects` | GET | Signed in · list the account's projects, most recently active first |
| `/api/workspace/projects` | POST | Signed in · 30/min · create a project (optional starter template) |
| `/api/workspace/projects/from-voice` | POST | Signed in · 10/min · transcribe a recording with Whisper and create a Groq-laid-out project stack |
| `/api/workspace/projects/<id>` | GET | Signed in · project details plus metadata-only tree |
| `/api/workspace/projects/<id>` | PATCH | Signed in · 30/min · update name and/or description |
| `/api/workspace/projects/<id>` | DELETE | Signed in · 30/min · delete project and cascade its tree |
| `/api/workspace/projects/<id>/files` | POST | Signed in · 120/min · create a file or folder |
| `/api/workspace/files/<id>` | GET | Signed in · open one file (returns `file_content`) |
| `/api/workspace/files/<id>` | PATCH | Signed in · 120/min · rename, save content, and/or move |
| `/api/workspace/files/<id>` | DELETE | Signed in · 120/min · delete a file or folder tree |

The `workspace_projects` and `workspace_files` tables, indexes, triggers, RLS
policies, and service-role grants are defined in `Supabase Schema/schema.md`.

## World

The **World** page at `/world` is linked from the top navigation for signed-in
users. It currently tracks Build runs. It polls recent actions every 3 seconds
and shows how many have started, completed, or failed, the average completion
time of completed actions, live running actions, and recent action history.

- **Storage:** actions are written best-effort to the Supabase `world_actions`
  table. If reads or writes fail, the service falls back to an in-process
  memory list. That fallback is limited to the current worker and is lost when
  the process restarts.
- **Timing:** `/api/build/run` stores `action_duration_ms` when an action
  finishes. The World summary averages those values for completed actions.

```mermaid
flowchart LR
    BuildAPI["POST /api/build/run"] --> Start["Create running action"]
    Start --> ActionDB[("world_actions")]
    Start --> Groq["Run prompt with Groq"]
    Groq --> Outcome{"Succeeded?"}
    Outcome -->|"yes"| Complete["Record completed + duration"]
    Outcome -->|"no"| Failed["Record failure + duration"]
    Complete --> ActionDB
    Failed --> ActionDB
    WorldUI["World dashboard"] -->|"poll every 3 seconds"| List["GET /api/world/actions"]
    List --> ActionDB
    ActionDB --> List
    List --> WorldUI
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/world/actions` | GET | Signed in · 120/min · recent AI actions and summary counts for the account (`limit`, max 100) |

## Voice Assistant

The **Voice Assistant** is an app-wide feature enabled from **Settings →
Voice Assistant**. The preference is stored in the browser per signed-in
account.

- **Floating robot:** when enabled, a robot icon floats in the bottom-right
  corner of every page and follows you as you navigate. Click it to expand a
  small assistant panel, or click the close button to collapse it back to the
  icon.
- **Record a command:** inside the panel, click the microphone (accepting the
  permission prompt) to start recording, and click it again to stop. The
  recording is sent to `POST /api/assistant/route`.
- **Transcript and response:** the panel shows what Whisper heard, then the
  assistant's short reply before it carries out the action.
- **Action routing:** Whisper transcribes the command and the AI model chooses
  the single most appropriate Festre page from a fixed server-side allowlist
  (including `/tools?tool=pipelines`, `/tools?tool=build`,
  `/tools?tool=notes`, and `/tools?tool=workspace`), then the assistant
  navigates there. Only in-app pages are reachable; no external actions run.
- **Security:** routing is restricted to the allowlist of Festre pages
  server-side, and the endpoint is signed-in and rate-limited.

```mermaid
flowchart LR
    Settings["Enable assistant in Settings"] --> Preference["Per-account browser preference"]
    Preference --> Robot["Floating assistant appears"]
    User["Record spoken command"] -->|"POST /api/assistant/route"| Whisper["Groq Whisper transcription"]
    Whisper --> Router["AI selects an allowed in-app route"]
    Router --> Reply["Return transcript, response, and route"]
    Reply --> Robot
    Robot --> Navigate["Navigate within Festre"]
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/assistant/route` | POST | Signed in · 10/min · Whisper transcript + response + allowed page route |

## Accounts and access

Festre uses email and password accounts stored in Supabase with Werkzeug
password hashes. Signup creates an account and sends a single-use, time-limited
email verification code (through Resend or SMTP). Login is rate-limited and
records login attempts; IP addresses are stored only as keyed HMAC-SHA256
hashes. The Account page (`/auth`) shows the signed-in profile, verification
state, and logout, while Settings (`/settings`) lets users switch the theme,
toggle the Voice Assistant, change their password, and request/confirm an email
change with another one-time code. Sessions are server-side (Redis in
production; filesystem fallback only in development) and every mutating
request carries a CSRF token.

```mermaid
flowchart LR
    Signup["Sign up (email + password)"] --> Code["Send one-time code (Resend / SMTP)"]
    Code --> Verify["Verify code"]
    Verify --> Login["Log in"]
    Login --> Session["Server-side session + CSRF token"]
    Session --> Redis["Redis in production"]
    Session --> Filesystem["Filesystem fallback in development"]
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/signup` | POST | 5/hour · create an account |
| `/api/login` | POST | 10/min · sign in |
| `/api/auth/send-code` | POST | 3/hour · send a verification code |
| `/api/auth/verify` | POST | 10/min · verify a code |
| `/api/auth/logout` | POST | Sign out and unlink hashed IP records |
| `/api/settings/change-password` | POST | 10/min · change password |
| `/api/settings/request-email-change` | POST | 3/hour · send email-change code |
| `/api/settings/confirm-email-change` | POST | 10/min · confirm new email |

## Contact

The Contact page (`/contact`) lets visitors send the Festre team a message.
Signed-in senders are associated with their account email; signed-out visitors
may send anonymously or with an email address that belongs to an account. The
message is stored in the Supabase `contact` table with subject (max 200
characters) and message (max 5,000 characters).

```mermaid
flowchart LR
    Visitor["Visitor or signed-in user"] -->|"POST /api/contact + CSRF"| Validate["Validate subject, message, and sender"]
    Validate --> ContactDB[("Supabase contact")]
    ContactDB --> Result["Return success or validation error"]
    Result --> Visitor
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/contact` | POST | 5/hour · store a contact enquiry |

## Help and guidance

The Help page (`/help`) is a sectioned user guide linked from the top
navigation. It covers getting started, the four Tools panels (Pipelines, Build,
Notes, Workspace), the World dashboard, Voice Assistant, account and settings
pages, and contact. Anchor links jump directly to each section.

## Responsive interface

The React single-page app adapts across desktop and mobile widths. The Tools
page fills the viewport without page scrolling, keeps the sidebar pinned on
wide screens, and stacks the sidebar above the active panel on small screens.
Each tool panel handles its own scrolling, dialogs are focus-trapped and
keyboard accessible (Escape closes the topmost dialog), and the Workspace tool
falls back to an inline project list on narrow layouts.

**Frontend:** `display/src/pages/tools/ToolsPage.tsx` lays out the full-viewport tool switcher,
`display/src/components/pipeline/PipelinesPanel.tsx` renders Festre Pipeline,
`display/src/components/build/BuildPanel.tsx` renders Build,
`display/src/components/notes/NotesPanel.tsx` renders Notes,
`display/src/components/workspace/WorkspacePanel.tsx` renders Workspace, and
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

- React app: `http://<TRUSTED_HOSTS-IP>:5173`
- Flask API: `http://<TRUSTED_HOSTS-IP>:5050`

You can also run them separately:

```bash
# Terminal 1 - backend
make run

# Terminal 2 - frontend
make frontend-dev
```

The development targets bind to the first IP in `TRUSTED_HOSTS` from `.env`.
Set `HOST` when invoking `make` to override it. Allow ports 5050 and 5173
through the VPS firewall to access the development servers remotely. The
interactive Flask debugger is disabled by these development targets.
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
    <tr><td><code>APP_ENV</code></td><td>App-factory mode for direct local runs: <code>development</code>, <code>testing</code>, or <code>production</code>. The Docker/Render WSGI entry point explicitly loads production mode.</td></tr>
    <tr><td><code>APP_PORT</code></td><td>Local development API port (default <code>5050</code>) and Docker host-published port (Compose defaults to <code>8000</code> if unset).</td></tr>
    <tr><td><code>PORT</code></td><td>Runtime port supplied by Render; do not set it manually there.</td></tr>
    <tr><td><code>HOST</code></td><td>Optional Makefile override for the development bind host. Otherwise the first value in <code>TRUSTED_HOSTS</code> is used.</td></tr>
    <tr><td><code>SECRET_KEY</code></td><td>Signs server-side session identifiers and CSRF tokens and keys IP-address HMACs. Changing it invalidates existing sessions and CSRF tokens.</td></tr>
    <tr><td><code>REDIS_URL</code></td><td>Redis connection used for sessions and rate limits. Compose uses its private Redis service URL; Render and bare-metal deployments use this value.</td></tr>
    <tr><td><code>SESSION_TYPE</code></td><td>Session backend; use <code>redis</code> in production.</td></tr>
    <tr><td><code>SESSION_PERMANENT</code></td><td>Whether sessions persist across browser restarts.</td></tr>
    <tr><td><code>SESSION_USE_SIGNER</code></td><td>Signs session identifiers before storage.</td></tr>
    <tr><td><code>SUPABASE_URL</code></td><td>Supabase project URL.</td></tr>
    <tr><td><code>SUPABASE_SECRET_KEY</code></td><td>Server-only key used by the backend for database access.</td></tr>
    <tr><td><code>SUPABASE_PUBLISHABLE_KEY</code></td><td>Optional fallback when the server-only key is not configured; verify the required Supabase grants and policies.</td></tr>
    <tr><td><code>RESEND_API_KEY</code></td><td>Sends verification-code emails (used when SMTP is not configured).</td></tr>
    <tr><td><code>AUTH_EMAIL_FROM</code></td><td>From address for auth-code emails. Defaults to <code>SMTP_USER</code>, then the verified <code>Festre &lt;no-reply@rover-solutions.com&gt;</code> sender.</td></tr>
    <tr><td><code>SMTP_HOST</code></td><td>Optional SMTP relay (e.g. <code>smtp-relay.brevo.com</code>, <code>smtp.gmail.com</code>). When set, auth emails go through SMTP instead of Resend and can reach any recipient.</td></tr>
    <tr><td><code>SMTP_PORT</code></td><td>SMTP port; defaults to <code>587</code> (STARTTLS).</td></tr>
    <tr><td><code>SMTP_USER</code> / <code>SMTP_PASSWORD</code></td><td>SMTP login. <code>SMTP_USER</code> also becomes the default From address.</td></tr>
    <tr><td><code>SMTP_USE_TLS</code></td><td>Use STARTTLS; defaults to <code>true</code>.</td></tr>
    <tr><td><code>GROQ_API_KEY_WHISPER</code></td><td>Preferred Groq key for Whisper transcription; falls back to the AI, OSS, and legacy Groq keys.</td></tr>
    <tr><td><code>GROQ_API_KEY_AI</code></td><td>Groq key used by chat-model features including Pipeline summaries, Build actions, Workspace layouts, and the Voice Assistant; falls back to <code>GROQ_API_KEY_OSS</code>, then <code>GROQ_API_KEY</code>.</td></tr>
    <tr><td><code>GROQ_API_KEY_OSS</code> / <code>GROQ_API_KEY</code></td><td>Fallback Groq keys used when a feature-specific key is not set.</td></tr>
    <tr><td><code>WORKSPACE_MODEL</code></td><td>Groq chat model for Workspace voice project layouts; defaults to <code>PIPELINES_MODEL</code>.</td></tr>
    <tr><td><code>WORKSPACE_FALLBACK_MODEL</code></td><td>Fallback Groq chat model for Workspace voice project layouts; defaults to <code>WORKSPACE_MODEL</code>.</td></tr>
    <tr><td><code>BUILD_MODEL</code></td><td>Groq chat model for Build actions; defaults to <code>openai/gpt-oss-120b</code>.</td></tr>
    <tr><td><code>BUILD_FALLBACK_MODEL</code></td><td>Fallback Groq chat model for Build actions; defaults to <code>BUILD_MODEL</code>.</td></tr>
    <tr><td><code>PIPELINES_MODEL</code></td><td>Groq chat model for Pipeline summaries; defaults to <code>openai/gpt-oss-120b</code>.</td></tr>
    <tr><td><code>PIPELINES_FALLBACK_MODEL</code></td><td>Fallback Groq chat model for Pipeline summaries.</td></tr>
    <tr><td><code>WHISPER_LANGUAGE</code></td><td>Optional transcription language; defaults to <code>en</code>.</td></tr>
    <tr><td><code>VOICE_STORAGE_QUOTA_MB</code></td><td>Free voice storage per account, in MB; defaults to <code>50</code>.</td></tr>
    <tr><td><code>VOICE_SIGNED_URL_TTL_SECONDS</code></td><td>Lifetime of voice playback links, in seconds; defaults to <code>3600</code>.</td></tr>
    <tr><td><code>TRUSTED_HOSTS</code></td><td>Comma-separated public Host-header allowlist in production; local development binds to its first value unless <code>HOST</code> overrides it.</td></tr>
    <tr><td><code>WEB_CONCURRENCY</code></td><td>Optional Gunicorn worker count; defaults to <code>2</code>.</td></tr>
  </table>
</details>

## Project structure

```text
rover-solutions/
├── display/                 React + TypeScript single-page app
│   ├── public/              Static assets and favicon
│   └── src/
│       ├── assets/          Icons and imagery
│       ├── components/      Navigation, pipeline, build, notes, workspace, voice, contact, and shared UI
│       ├── contexts/        Auth, theme, and flash-message providers
│       ├── lib/             Typed API client and theme helpers
│       └── pages/           Home, Tools, Help, Contact, login, signup, auth, settings, world
├── main/
│   ├── __init__.py          Flask app factory and blueprint registration
│   ├── extensions.py        Login, sessions, CSRF, rate limits, Supabase
│   └── src/
│       ├── models/          Account model
│       ├── services/        Account, email, world action, and external-service logic
│       └── routes/          JSON API blueprints (auth, pipeline, build, notes, workspace, voice, world, etc.) and SPA serving
├── Supabase Schema/         Database schema, setup SQL, triggers, and RLS docs
├── Features.md              In-depth guide to every feature and the future roadmap
├── Future.md                Working notes and deferred voice/Whisper ideas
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
      <td><code>pipeline_files</code></td>
      <td><code>pipeline_id</code>, <code>user_id</code>, <code>pipeline_title</code>, <code>pipeline_description</code>, <code>pipeline_markdown</code>, <code>pipeline_created_at</code>, <code>pipeline_updated_at</code></td>
    </tr>
    <tr>
      <td><code>workspace_projects</code></td>
      <td><code>project_id</code>, <code>user_id</code>, <code>project_name</code>, <code>project_description</code>, <code>project_created_at</code>, <code>project_updated_at</code></td>
    </tr>
    <tr>
      <td><code>workspace_files</code></td>
      <td><code>file_id</code>, <code>project_id</code>, <code>user_id</code>, <code>parent_id</code>, <code>file_name</code>, <code>file_kind</code>, <code>file_language</code>, <code>file_content</code>, <code>file_created_at</code>, <code>file_updated_at</code></td>
    </tr>
    <tr>
      <td><code>world_actions</code></td>
      <td><code>action_id</code>, <code>user_id</code>, <code>action_name</code>, <code>build_id</code>, <code>action_status</code>, <code>action_started_at</code>, <code>action_completed_at</code>, <code>action_duration_ms</code>, <code>action_error</code></td>
    </tr>
    <tr>
      <td><code>Festre Voice</code></td>
      <td><code>voice_id</code>, <code>user_id</code>, <code>voice_author</code>, <code>voice_title</code>, <code>voice_description</code>, <code>voice_file_path</code>, <code>voice_recording_length_seconds</code>, <code>uploaded_at</code></td>
    </tr>
  </table>
</details>

**Feature tables:** `build_files`, `pipeline_files`, `workspace_projects`,
`workspace_files`, and `world_actions` must exist in Supabase with service-role
grants for persistent Build files, Pipeline markdown files, Workspace projects
and file trees, and World action history. If reads or writes to
`world_actions` fail, the application uses an in-process memory fallback;
that history is not shared across Gunicorn workers and is lost on restart.

**Database privileges:** the backend uses the secret (`service_role`) key, which
bypasses RLS but still needs explicit table grants. Run this once in the
Supabase SQL Editor (otherwise PostgREST returns `42501 permission denied`):

```sql
grant select, insert, update, delete on public.notes to service_role;
grant select, insert, update, delete on public.note_data to service_role;
grant select, insert, update, delete on public.build_files to service_role;
grant select, insert, update, delete on public.pipeline_files to service_role;
grant select, insert, update, delete on public.workspace_projects to service_role;
grant select, insert, update, delete on public.workspace_files to service_role;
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
cd /path/to/rover-solutions
sudo systemctl enable --now docker
sudo docker compose up --pull always --build -d
sudo docker compose ps
```

The detached Compose stack keeps running after an SSH or desktop disconnect.
Docker is enabled at boot, and both Compose services use
`restart: unless-stopped`, so Docker restarts them after a VPS reboot unless you
explicitly stopped them. If your Linux account does not have Docker-group
access, prefix Docker commands with `sudo`.

The image builds the React bundle in a Node stage, installs the Python runtime
in a separate stage, and serves the app with Gunicorn inside the web container
on port `8000`. The host port comes from `APP_PORT` in `.env` (Compose defaults
to `8000` if it is unset). The React bundle is served by Flask; Vite's
development port `5173` is not used by this deployment. Compose supplies Redis
and forwards the configured Supabase, email, and Groq settings from `.env` to
the web container.

The Compose service runs the production WSGI entry point regardless of the
`APP_ENV` value in `.env` and requires a real `SECRET_KEY`. Production session
cookies are marked `Secure`, so serve this deployment through HTTPS (for
example, a TLS reverse proxy). Accessing it directly over plain HTTP can make
the browser omit the session cookie and cause login or CSRF failures.

Useful container commands, run from the project directory:

```bash
sudo docker compose ps
sudo docker compose logs -f web    # Ctrl+C stops log viewing, not the containers
sudo docker compose restart web
sudo docker compose stop           # Stop containers but keep them
sudo docker compose start          # Start stopped containers
sudo docker compose down           # Remove containers/network; named data volumes remain
```

Avoid `docker compose down -v` unless you intend to delete the persistent Redis and app-instance volumes.

For hot-reload development, use `make start` instead of the Docker web service. It occupies ports `5050` and `5173`; do not run both modes simultaneously. A `tmux` session can keep development servers alive after disconnect, but only Docker's restart policy brings the Compose services back after reboot.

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
| `PIPELINES_MODEL` / `PIPELINES_FALLBACK_MODEL` | Optional chat models for Pipeline summaries. |
| `WORKSPACE_MODEL` / `WORKSPACE_FALLBACK_MODEL` | Optional chat models for voice-generated Workspace project layouts. |
| `WHISPER_LANGUAGE` | Optional transcription language; defaults to `en`. |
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
