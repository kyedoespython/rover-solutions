src is where the body of the app is held

whats inside:
    templates (with embedded css and js),
    models (database table structure only),
    services (validation, password hashing, database reads/writes),
    routes,

```mermaid
flowchart TD
    Src["src/"] --> Templates["templates (embedded CSS + JS)"]
    Src --> Models["models (database table structure)"]
    Src --> Services["services (validation, hashing, DB reads/writes)"]
    Src --> Routes["routes (API blueprints)"]
```
