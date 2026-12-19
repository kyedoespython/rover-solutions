# Festre — Feature Guide

Festre is a voice-first workspace for capturing spoken questions, turning them
into transcripts and AI actions, and keeping the results organized in one
private account. This document explains every feature that is live today, how
to use it, the limits and privacy rules that apply, and the features planned
for the future.

- **Live features today:** Festre Pipeline, Build, Notes, Workspace, World,
  Voice Assistant, Accounts and access, Contact, Help, and the responsive app
  shell.
- **Planned / future work:** listed in the [Future features](#future-features)
  section at the end of this file.
- **Quick reference:** the root [`README.md`](README.md) contains setup,
  deployment, environment variables, and a condensed summary of each feature.

## Contents

1. [Getting around](#getting-around)
2. [Festre Pipeline](#festre-pipeline)
3. [Build](#build)
4. [Notes](#notes)
5. [Workspace](#workspace)
6. [World](#world)
7. [Voice Assistant](#voice-assistant)
8. [Accounts and access](#accounts-and-access)
9. [Contact](#contact)
10. [Help and guidance](#help-and-guidance)
11. [Responsive interface](#responsive-interface)
12. [Security and privacy](#security-and-privacy)
13. [Limits at a glance](#limits-at-a-glance)
14. [Future features](#future-features)

---

## Getting around

| Page | Route | What it is for |
|---|---|---|
| Home | `/` | Landing hero with a **Begin your journey** button that opens the Tools workspace. |
| Tools | `/tools` | Full-viewport workspace with the **Pipelines**, **Build**, **Notes**, and **Workspace** tools in the left sidebar. Use `/tools?tool=pipelines`, `/tools?tool=build`, `/tools?tool=notes`, or `/tools?tool=workspace` to deep-link a tool. `/festre` is kept as an alias. |
| World | `/world` | Signed-in dashboard of AI action runs, success/failure counts, average duration, and live running actions. |
| Account | `/auth` | Signed-in profile, email verification state, and logout. |
| Settings | `/settings` | Theme, Voice Assistant toggle, password change, email change and verification, and logout. |
| Contact | `/contact` | Message form for reaching the Festre team. |
| Help | `/help` | Sectioned in-app user guide with jump links. |
| Login / Signup | `/login`, `/signup` | Sign in to an existing account or create a new one. |

Guest access to the four Tools is intentionally locked. Signed-out visitors see
a dimmed preview of the active tool with **Log in to unlock** and **Create a
free account** actions. After signing in, they are returned to the exact tool
they were viewing.

---

## Festre Pipeline

**Where:** Tools → Pipelines (`/tools?tool=pipelines`)

Festre Pipeline turns a spoken voice note into a markdown summary you can save
and reuse as a pipeline file.

### Recording

- Click the microphone button to start recording and click it again to stop.
- While recording, a large pulsing button and an animated waveform show that
  audio is being captured, and a timer shows the elapsed length.
- Audio is captured in the browser. Only the **latest** recording is kept in the
  browser's IndexedDB under one fixed key; recording again overwrites the
  previous audio. Audio is never written to the database by Pipelines.
- Before the browser's microphone prompt appears, Festre shows its own
  accessible microphone-access dialog (focus-trapped, Escape to dismiss). If
  microphone permission is denied, nothing is recorded and the panel explains
  what to allow.

### Whisper summary

When a recording stops, Festre sends the audio to
`POST /api/pipeline/summarize`. The backend:

1. Transcribes the recording with Groq's hosted Whisper model
   (`whisper-large-v3-turbo`).
2. Derives a short topic (up to 80 characters) from the transcript.
3. Summarizes the transcript into markdown with the configured Pipeline chat
   model (`PIPELINES_MODEL`, falling back to `PIPELINES_FALLBACK_MODEL`).

The topic and summary are shown in the Pipelines panel, and the topic is
prefilled as the title of a new pipeline markdown file. Summarization is
limited to 10 requests per minute per account.

```mermaid
flowchart LR
    Record["Record a voice note"] --> Stop["Stop: audio finalized to WAV 16 kHz"]
    Stop --> Whisper["Groq Whisper transcription"]
    Whisper --> Topic["Derive topic"]
    Whisper --> Model["PIPELINES_MODEL markdown summary"]
    Topic --> Prefill["Topic prefilled as title"]
    Model --> Save["Save as pipeline_files markdown"]
```

### Live pipeline flow

The Pipelines panel renders a black-bordered flow of action boxes (record
voice, Whisper transcription, Groq model, the generated action title, and
save), connected by lines that carry an animated blue flow while an action is
running. Each box is coloured as pending, active, or done, and the action
title box shows the topic/title produced by Whisper + Groq (for example,
"Flask Server").

### Saved pipelines

- Saved pipeline files live in the Supabase `pipeline_files` table, scoped to
  your account. Only the title, description, and markdown are stored.
- Saved pipelines are shown in a dedicated **Saved pipelines** section as
  compact boxes with their data inside.
- Use the bottom navigation inside the Pipelines panel to create, read, update,
  and delete pipeline markdown files.
- Limits: 100 pipeline files per account, 120-character title, 500-character
  description, and 20,000 characters of markdown.
- Create, update, and delete requests are limited to 30 per minute.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/pipeline/summarize` | POST | Signed in · 10/min · Whisper transcript + topic + markdown summary |
| `/api/pipeline` | GET | Signed in · list saved pipeline markdown files |
| `/api/pipeline` | POST | Signed in · 30/min · create a pipeline markdown file |
| `/api/pipeline/<id>` | PATCH | Signed in · 30/min · update a pipeline markdown file |
| `/api/pipeline/<id>` | DELETE | Signed in · 30/min · delete a pipeline markdown file |

### Legacy voice API

The voice and transcribe panels were removed from the Tools sidebar, but the
`/api/voice/*` routes remain available for older clients and direct API use.
They provide:

- **Private audio storage:** recordings are stored in the private Supabase
  bucket `Festre Audio Files` under `<user_id>/<uuid>.<ext>`; they are never
  served through permanent public URLs.
- **Compression:** FFmpeg re-encodes saved audio to mono 16 kHz MP3 at 48 kbps
  when available; accepted upload formats are `.wav` and `.mp3`, up to 16 MB.
- **Signed playback:** the API returns short-lived signed URLs
  (`VOICE_SIGNED_URL_TTL_SECONDS`, default 3,600 seconds). A fresh URL can be
  requested when one expires.
- **Quota:** 50 MB of free storage per account by default
  (`VOICE_STORAGE_QUOTA_MB`). Usage is calculated from the account's objects in
  the bucket.
- **Recording CRUD:** list, rename/describe, and delete saved recordings.
- **Transcription:** `POST /api/voice/transcribe` streams audio to Whisper and
  returns the transcript (10/min).

| Endpoint | Method | Notes |
|---|---|---|
| `/api/voice/upload` | POST | Signed in · 10/day per user · save compressed recording |
| `/api/voice/storage` | GET | Signed in · used/quota/remaining MB |
| `/api/voice/transcribe` | POST | Signed in · 10/min · Whisper transcription |
| `/api/voice/recordings` | GET | Signed in · list saved recordings with signed URLs |
| `/api/voice/recordings/<id>/url` | GET | Signed in · refresh a signed playback URL |
| `/api/voice/recordings/<id>` | PATCH | Signed in · rename/describe a recording |
| `/api/voice/recordings/<id>` | DELETE | Signed in · delete the row and stored audio |

`POST /api/compression/audio` is also available for audio compression (10/min,
signed in).

---

## Build

**Where:** Tools → Build (`/tools?tool=build`)

Build stores reusable markdown instruction files and runs them against a
transcript with AI.

### Managing Build files

- The layout matches Notes: a saved-files list on the left and a full-size
  editor on the right with a name, optional description, and a large markdown
  writing area.
- Create, edit, and delete Build files per account.
- Caps: 100 Build files per account, 120-character name, 500-character
  description, and 12,000 characters of markdown.
- Build files are stored in the Supabase `build_files` table, scoped to your
  account.

### Using `{{transcription}}`

Include `{{transcription}}` anywhere in the markdown to place the transcript
exactly at that point. If the placeholder is omitted, the transcript is
appended under a `Transcription:` heading after the markdown content. Incoming
transcripts longer than 20,000 characters are truncated.

### Running a Build action

1. **Create a Build file** with a name, optional description, and markdown
   instructions.
2. **Provide a transcript** together with the Build file id (for example from a
   legacy voice recording or another client).
3. **Run the action** with `POST /api/build/run`. The request goes to Groq's
   chat API using `BUILD_MODEL` (default `openai/gpt-oss-120b`), then
   `BUILD_FALLBACK_MODEL` on failure. The API key comes from
   `GROQ_API_KEY_AI`, falling back to `GROQ_API_KEY_OSS`, then
   `GROQ_API_KEY`.
4. **Track it in World.** Every run creates a `world_actions` record with
   `action_status`, `action_started_at`, `action_completed_at`,
   `action_duration_ms`, and any error message.

```mermaid
flowchart LR
    Create["Create Build markdown"] --> Merge["Merge transcript via placeholder"]
    Merge --> Run["POST /api/build/run (Groq BUILD_MODEL)"]
    Run --> Output["AI output"]
    Run --> World["world_actions record"]
    World --> Dashboard["World dashboard"]
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/build` | GET | Signed in · lists the account's Build files |
| `/api/build` | POST | Signed in · 30/min · create a Build file |
| `/api/build/<id>` | PATCH | Signed in · 30/min · update a Build file |
| `/api/build/<id>` | DELETE | Signed in · 30/min · delete a Build file |
| `/api/build/run` | POST | Signed in · 10/min · run a Build against a transcript |

---

## Notes

**Where:** Tools → Notes (`/tools?tool=notes`)

Notes is a private long-form writing space with no separate page.

- Pick a saved note from the list on the left or start a new one.
- The editor has a title and optional description at the top, a **Save as empty
  note** action that creates the note before any body text is written, and a
  writing area filling the rest of the right side.
- Save updates with **Save note**, or delete the note from the list.
- Limits: 200 notes per account, 200-character title (required), 500-character
  description, and 50,000 characters per note.
- Notes are stored in the Supabase `notes` table with timestamps in
  `note_data`, scoped to your account.
- Create, update, and delete requests are limited to 30 per minute.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/notes` | GET | Signed in · list the account's notes |
| `/api/notes` | POST | Signed in · 30/min · create a note (`title` required) |
| `/api/notes/<id>` | PATCH | Signed in · 30/min · update a note |
| `/api/notes/<id>` | DELETE | Signed in · 30/min · delete a note |

---

## Workspace

**Where:** Tools → Workspace (`/tools?tool=workspace`)

Workspace is a VS Code-style coding environment with coding projects, a nested
folder and file tree, and a full code editor. Everything belongs to your
account.

### Voice projects

- Click **Voice project** in the sidebar (or on the Workspace welcome screen)
  to describe a project out loud: the app idea, stack, and features you want.
- Recording uses the browser microphone. Audio is finalized to a mono 16 kHz
  WAV and only the latest recording is kept in the browser's IndexedDB cache
  (`festre-workspace-voice-cache`), separate from the Pipeline cache. Play it
  back or click **Create project from recording** to reuse the cached audio.
- When recording stops, Festre uploads it to
  `POST /api/workspace/projects/from-voice`. The backend transcribes it with
  Groq Whisper `whisper-large-v3-turbo`, then asks the Groq chat model
  (`WORKSPACE_MODEL`, defaulting to `PIPELINES_MODEL`) for a project stack
  layout: a project name, description, technology stack labels, and relative
  file paths with starter code. The Groq key comes from `GROQ_API_KEY_AI`,
  falling back to `GROQ_API_KEY_OSS`, `GROQ_API_KEY`, then
  `GROQ_API_KEY_WHISPER`.
- The layout is validated and saved as a normal project: intermediate path
  segments become folders, leaf files receive language labels and content, and
  the project opens immediately in the editor. Generated projects follow the
  same caps as manual projects (50 projects per account, 500 nodes per project,
  200,000 characters per file) and are limited to 40 generated files.
- Audio is sent straight to Groq and is never stored in Supabase by this
  feature. The recording stays only in the browser cache.

```mermaid
flowchart LR
    Record["Record + cache audio (IndexedDB)"] --> Upload["POST /api/workspace/projects/from-voice"]
    Upload --> Whisper["Whisper transcribe"]
    Whisper --> Groq["Groq chat layout (WORKSPACE_MODEL)"]
    Groq --> Validate["Validate paths, content, limits"]
    Validate --> Save["Save project + nested tree"]
    Save --> Open["Open in editor"]
```

### Projects

- **Create a project** from the sidebar's **New project** button. The New
  project dialog asks for a name, optional description, and starter template:
  - **Blank** — an empty project ready for your files.
  - **Python** — starter `app/main.py` and `README.md`.
  - **Web** — starter `index.html`, `styles.css`, and `app.js`.
- **Switch projects inline:** when a project is loaded, click **Load project**
  in the sidebar to expand or hide the project list directly inside the
  sidebar. There is no separate load-project popup window; clicking a project
  loads its tree immediately.
- **Edit a project inline:** click the pencil icon on the active project (or
  on a project in the list) to edit its name and description in place, then
  click **Save** or **Cancel** (Escape also cancels). No edit modal is used.
- **Delete a project** with the trash icon. A focused confirmation dialog
  warns that the project and all of its files will be permanently deleted.
- Caps: 50 projects per account, 120-character names, 500-character
  descriptions. Project names must be unique per account.

### Explorer tree

- Create **files** and **folders** at the project root or inside the currently
  selected folder using **New file** and **New folder**. Creation happens inline
  in the tree; Enter submits and Escape cancels.
- Click a folder's chevron or label to expand or collapse it. Folders open
  expanded when a project loads.
- Rename files and folders inline with the pencil icon.
- Select a folder to make it the target for new items; use **Use root** to go
  back to the project root.
- Delete files and folders with the trash icon. Folders cascade to their
  children, and the confirmation dialog reports how many nested items will go
  with the folder. If a deleted folder contains the open file with unsaved
  edits, the dialog warns that those edits will be lost.
- Names cannot contain `/`, `\`, or control characters, cannot be `.` or `..`,
  and cannot duplicate a sibling name in the same parent.
- Caps: 500 nodes (files + folders) per project, 120-character names.

### Code editor

- Click a file in the Explorer to fetch its saved content on demand. Only the
  file you open is requested; opening a project downloads tree metadata only.
- The editor provides line numbers, a breadcrumb path, a language label
  derived from the file extension, a live cursor line/column readout, a
  character counter, and Saved/Unsaved status in the status bar.
- **Tab** inserts two spaces. **Ctrl/Cmd+S** (or the **Save** button) saves the
  file. A file can hold up to 200,000 characters and is normalized to LF line
  endings.
- Unsaved changes are protected: switching to another file or project, starting
  a new project, or leaving the page asks for confirmation before discarding
  edits. The browser's leave-page warning is also enabled while edits are
  unsaved.
- Language labels: Python, JavaScript, TypeScript, HTML, CSS, SCSS, JSON,
  Markdown, SQL, Shell, YAML, TOML, XML, C, C++, C#, Java, Kotlin, Ruby, PHP,
  Go, Rust, Swift, CSV, plaintext, Dockerfile, and Makefile; other extensions
  show Plaintext.

### Storage and privacy

- `workspace_projects` holds one lightweight row per project.
- `workspace_files` stores the tree as an adjacency list using `parent_id`
  (`null` means the project root). Folders store empty content and no language;
  code is stored once on the file row.
- Deleting a folder cascades to its children; deleting a project cascades to
  its whole tree.
- Every query filters by the signed-in `user_id`. UUIDs, parent folders, move
  targets, and folder cycles are validated on the server. `PATCH` can rename,
  save content, and/or move an item, but files can only be created or moved into
  folders in the same project, and a folder cannot be moved into itself or its
  own contents.
- Tree listings (`GET /api/workspace/projects/<id>`) never include
  `file_content`; `GET /api/workspace/files/<id>` is the only route that returns
  code.
- All mutations require CSRF protection and are rate-limited: 30/min for
  project create/update/delete, 120/min for file/folder create/update/delete.
- Only three kinds of dialogs exist in Workspace: the **New project** form,
  the **Voice project** recorder, and confirmation dialogs for deletes and
  discarding unsaved changes. Routine actions (creating, renaming, saving,
  deleting files, switching projects, and editing project details) complete
  inline with no success toast popups; error messages still appear as toasts
  so failures are never silent.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/workspace/projects` | GET | Signed in · list projects, most recently active first |
| `/api/workspace/projects` | POST | Signed in · 30/min · create a project with optional starter template |
| `/api/workspace/projects/from-voice` | POST | Signed in · 10/min · Whisper transcript + Groq stack layout saved as a project |
| `/api/workspace/projects/<id>` | GET | Signed in · project details plus metadata-only tree |
| `/api/workspace/projects/<id>` | PATCH | Signed in · 30/min · update project name and/or description |
| `/api/workspace/projects/<id>` | DELETE | Signed in · 30/min · delete project and cascade its tree |
| `/api/workspace/projects/<id>/files` | POST | Signed in · 120/min · create a file or folder |
| `/api/workspace/files/<id>` | GET | Signed in · open one file and return its `file_content` |
| `/api/workspace/files/<id>` | PATCH | Signed in · 120/min · rename, save content, and/or move |
| `/api/workspace/files/<id>` | DELETE | Signed in · 120/min · delete a file or folder tree |

The complete `workspace_projects` / `workspace_files` schema, indexes, triggers,
RLS policies, and setup SQL live in
[`Supabase Schema/schema.md`](Supabase%20Schema/schema.md).

---

## World

**Where:** `/world` (top navigation for signed-in users)

World is the live dashboard for AI actions started by Festre.

- **Summary cards:** actions started, actions that reached their target/goal,
  failed actions, and average completion time of completed actions.
- **Live view:** currently running actions and recent action history refresh
  every 3 seconds.
- **Timing:** when `/api/build/run` finishes, it stores `action_duration_ms`;
  World averages those values for completed actions.
- **Storage:** actions are written best-effort to the Supabase `world_actions`
  table scoped to your account. If the table is unavailable in local
  development, a small in-process memory list (up to 200 actions) keeps the
  page usable for the current worker process only.
- `/api/world/actions` is limited to 120 requests per minute and accepts a
  `limit` parameter capped at 100.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/world/actions` | GET | Signed in · 120/min · recent actions and summary counts (`limit`, max 100) |

---

## Voice Assistant

**Where:** Settings → Voice Assistant, then the floating robot icon in the
bottom-right corner of every page.

- Enable **Voice Assistant** in Settings to show a robot icon that floats in the
  bottom-right corner of every page and follows you as you navigate. The
  preference is stored in the browser per signed-in account.
- Click the robot to expand a small assistant panel; click the close button to
  collapse it back to the icon.
- Click the microphone (accepting the permission prompt) to start recording a
  spoken command, and click it again to stop.
- The recording is sent to `POST /api/assistant/route`. The panel first shows
  the Whisper transcript, then the assistant's short reply, then navigates to
  the matching page. Destinations are restricted to a server-side allowlist
  including `/tools?tool=pipelines`, `/tools?tool=build`, `/tools?tool=notes`,
  and `/tools?tool=workspace`, plus other Festre pages. No external actions run.
- The route is signed-in only and limited to 10 requests per minute.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/assistant/route` | POST | Signed in · 10/min · Whisper transcript + response + allowed page route |

---

## Accounts and access

Festre uses email and password accounts stored in Supabase.

- **Sign up** at `/signup`. Passwords are stored only as Werkzeug password
  hashes. Signup is rate-limited to 5 attempts per hour.
- **Verify your email** with a one-time numeric code sent through Resend or
  SMTP. Codes are short-lived (10 minutes) and single-use. Sending a code is
  limited to 3 per hour; verifying is limited to 10 per minute.
- **Log in** at `/login` (limited to 10 per minute). Login attempts are tracked
  in the `logins` table.
- **Account page** (`/auth`) shows your signed-in profile, verification state,
  and logout.
- **Settings** (`/settings`) lets you switch the theme, toggle Voice Assistant,
  change your password (10/min), request an email change with a verification
  code (3/hour), confirm the new email (10/min), and log out.
- **Logout** clears the server-side session and removes the account's links in
  `account_ip_addresses`.
- **IP privacy:** Festre never stores raw IP addresses. The `ip` table stores a
  keyed HMAC-SHA256 hash (keyed with `SECRET_KEY`) so repeat visits from the
  same network can be recognized without retaining the address.
- Sessions are server-side through Redis in production, and every mutating
  request requires a valid CSRF token.

```mermaid
flowchart LR
    Signup["Sign up (email + password)"] --> Hash["Store Werkzeug password hash"]
    Hash --> Code["Email one-time code (Resend / SMTP)"]
    Code --> Verify["Verify code (10 min expiry)"]
    Verify --> Login["Log in (rate-limited)"]
    Login --> Session["Server-side session (Redis) + CSRF"]
```

| Endpoint | Method | Notes |
|---|---|---|
| `/api/signup` | POST | 5/hour · create an account |
| `/api/login` | POST | 10/min · sign in |
| `/api/auth/send-code` | POST | 3/hour · send verification code |
| `/api/auth/verify` | POST | 10/min · verify code |
| `/api/auth/logout` | POST | sign out |
| `/api/settings/change-password` | POST | 10/min · change password |
| `/api/settings/request-email-change` | POST | 3/hour · send email-change code |
| `/api/settings/confirm-email-change` | POST | 10/min · confirm email change |
| `/api/session` | GET | current session/user |
| `/api/csrf` | GET | issue a CSRF token |

---

## Contact

**Where:** `/contact` (linked from the top navigation)

- Signed-in visitors send a message tied to their account; signed-out visitors
  may leave their email blank (anonymous) or use an email address that belongs
  to an account.
- Limits: subject up to 200 characters, message up to 5,000 characters, and
  5 submissions per hour.
- Messages are stored in the Supabase `contact` table for the team.

| Endpoint | Method | Notes |
|---|---|---|
| `/api/contact` | POST | 5/hour · store a contact enquiry |

---

## Help and guidance

**Where:** `/help` (linked from the top navigation)

A sectioned user guide covering getting started, Pipelines, Build, Notes,
Workspace, World, Voice Assistant, account/settings, and contact. Jump links at
the top scroll directly to each section. This in-app guide mirrors the shortcut
version in `README.md`; `Features.md` (this file) is the full reference.

---

## Responsive interface

- Festre is a React 19 + TypeScript single-page app styled with Tailwind CSS.
- The Tools page fills the viewport beneath the top navigation without page
  scrolling. The sidebar is pinned on wide screens and stacks above the active
  panel on small screens; each tool panel scrolls internally.
- One tool is active at a time. The active tool can be deep-linked with
  `?tool=`.
- Dialogs are rendered through a portal, trap keyboard focus, close on Escape
  and backdrop click, and restore focus to the page. The topmost dialog handles
  keyboard events when confirmations stack over another dialog.
- Workspace falls back to an inline, scrollable project list on narrow screens.

---

## Security and privacy

- **Authentication required:** every feature route and API endpoint except
  login, signup, contact, session, CSRF, and the SPA shell requires a signed-in
  account.
- **Ownership scoping:** every Supabase query for notes, Build files, Pipeline
  files, Workspace projects/files, World actions, and voice recordings filters
  by the signed-in `user_id`.
- **CSRF protection:** Flask-WTF tokens are required on every mutating request,
  and the frontend retries once with a fresh token if a session token expires.
- **Rate limiting:** applied to auth, contact, Pipeline, Build, Notes,
  Workspace, Voice Assistant, World, and legacy voice/compression endpoints.
- **Private files:** voice recordings live in a private Supabase bucket and are
  exposed only through short-lived signed URLs when using the legacy voice
  library; Pipeline and Workspace voice recordings stay in browser IndexedDB
  and are sent directly to Groq for transcription. Workspace file contents are
  fetched only when a file is opened and are never included in project tree
  listings.
- **Server-only database key:** the backend uses the Supabase secret
  (`service_role`) key; tables have deny-all RLS policies for `anon` and
  `authenticated` roles and explicit service-role grants.
- **Hashed secrets and IPs:** passwords use Werkzeug hashes; IP addresses are
  stored only as keyed HMAC-SHA256 hashes.
- **Input validation:** lengths, UUID formats, file/folder names, parent
  folders, move cycles, MIME/extension types, and item caps are validated on
  the server before database writes.
- **Email codes:** short-lived (10 minutes), single-use, and rate-limited.
- **Secrets:** a single gitignored `.env` file holds local secrets; production
  refuses to start when required secrets are missing.

---

## Limits at a glance

| Area | Limit |
|---|---|
| Pipeline files | 100 per account; 120-char title, 500-char description, 20,000-char markdown |
| Build files | 100 per account; 120-char name, 500-char description, 12,000-char markdown, 20,000-char transcript |
| Notes | 200 per account; 200-char title, 500-char description, 50,000-char content |
| Workspace projects | 50 per account; 120-char name, 500-char description |
| Workspace voice layout | 40 generated files; 8 path levels; 200,000 chars per file |
| Workspace nodes | 500 files/folders per project; 120-char names; 200,000 chars per file |
| Voice storage | 50 MB per account by default; 16 MB max upload; signed URLs last 3,600s by default |
| Pipeline recording cache | Latest recording only, stored in browser IndexedDB, never in the database |
| Contact | 200-char subject, 5,000-char message |
| Auth code lifetime | 10 minutes, single-use |
| World memory fallback | 200 actions per worker process in local development |

---

## Future features

These are planned or proposed improvements that are **not implemented yet**.
They are documented here so users and contributors understand where the product
is heading.

### Voice and Pipeline

- **MP3 export** — browsers cannot natively encode MP3; add a JS encoder (for
  example `lamejs`) or server-side conversion. Only `.wav` export is wired up
  today.
- **Saved-list pagination** — `GET /api/voice/recordings` returns every row for
  the account. Add paging and a "load more" control for accounts with many
  recordings.
- **Snip UX** — add a visual waveform and selection for cutting a section of a
  recording.
- **Orphan cleanup** — a failed row insert already removes the stored object; a
  periodic sweep for objects with no matching row would cover crashes between
  the two writes.
- **Quota enforcement race** — two simultaneous saves can both pass the usage
  check. A per-user lock or a server-side size column would make the quota
  strict under concurrency.
- **Re-enable voice/transcribe panels (optional)** — the legacy `/api/voice/*`
  routes still work; a future Tools panel could surface the private recording
  library and transcription UI again.

### World

- **Durable shared action history** — ensure `world_actions` is present in every
  deployment with service-role grants so action history is shared across
  Gunicorn workers and restarts instead of relying on the local in-memory
  fallback.
- **Richer filters and history** — future additions could add date/status
  filtering, action detail views, and per-Build drilldowns on the World
  dashboard.

### Workspace

- **Syntax highlighting and themes** — the editor currently provides line
  numbers, language labels, and monospace editing; highlighting is a planned
  enhancement.
- **Multiple open tabs and split views** — open several files at once with tab
  management, dirty indicators per tab, and side-by-side editing.
- **Find and replace / quick open** — project-wide search, in-file find and
  replace, and a quick-open file palette.
- **Drag-and-drop moves and a move UI** — the API already supports moving files
  and folders under another folder with cycle prevention; a drag-and-drop
  explorer action is planned.
- **Project import/export** — download a project tree as an archive and import
  files into a new project.
- **Version history** — snapshots or revision history for files, with restore.
- **Collaboration and sharing** — optional shared projects with explicit
  permissions, while keeping private projects owner-only by default.
- **Code execution / preview** — sandboxed preview for the web starter template
  or running Python projects, with strict isolation and resource limits.

### Accounts and platform

- **Stronger account controls** — optional two-factor authentication, active
  session management, and account deletion/export flows.
- **Admin tooling** — review contact submissions and account reports securely
  from an authenticated internal dashboard.
- **More AI providers** — pluggable model configuration while keeping API keys
  server-side only.
