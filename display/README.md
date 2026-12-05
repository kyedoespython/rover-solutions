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
│   ├── feedback/    # Flash messages
│   └── navigation/  # Page navigation
├── contexts/        # Auth and flash-message state
├── lib/             # API client
└── pages/
    ├── auth/        # /auth
    ├── contact/     # /contact
    ├── home/        # /
    ├── login/       # /login
    ├── not-found/   # 404 fallback
    ├── payment/     # /payment
    └── signup/      # /signup
```

## Development

```bash
npm install
npm run dev
```

The Vite dev server proxies `/api` requests to the Flask app on
`http://127.0.0.1:5000`. Start the backend from the repository root:

```bash
flask --app main run --port 5000 --debug
```

## Production build

```bash
npm run build
```

The output is written to `dist/`, which Flask serves together with the React
Router history fallback.
