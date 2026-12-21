# Festre frontend

React + TypeScript + Vite application for Festre, styled with Tailwind CSS v4.
The Flask backend lives in the repository root and exposes JSON endpoints under
`/api`.

## Structure

```
src/
├── assets/
│   ├── icons/       # Logos and data-type icons
│   └── images/      # Plot previews and other images
├── components/
│   ├── contact/     # Home page contact section
│   ├── feedback/    # Flash messages
│   └── navigation/  # Page navigation
├── contexts/        # Auth and flash-message state
├── lib/             # API client
└── pages/
    ├── auth/        # /auth
    ├── home/        # /
    ├── login/       # /login
    ├── not-found/   # 404 fallback
    └── signup/      # /signup
```

```mermaid
flowchart LR
    Pages["pages/ (routes)"] --> Components["components/ (UI)"]
    Components --> Contexts["contexts/ (auth, flash)"]
    Components --> Api["lib/api.ts"]
    Api -->|"fetch /api"| Flask["Flask backend /api"]
```

## Development

```bash
npm install
npm run dev
```

The Vite dev server proxies `/api` requests to Flask. From the repository
root, start the backend and frontend with:

```bash
make start
```

## Production build

```bash
npm run build
```

The output is written to `dist/`, which Flask serves together with the React
Router history fallback.
