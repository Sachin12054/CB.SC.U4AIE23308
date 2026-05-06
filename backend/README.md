# Local Backend

## Setup

1. Copy `.env.example` to `.env`
2. Fill in your PostgreSQL password
3. Run:

```bash
npm install
npm run dev
```

## API

- `GET /api/health`
- `GET /api/notifications`
- `GET /api/notifications/:id`
- `PATCH /api/notifications/:id/read`
- `DELETE /api/notifications/:id`
- `GET /api/notifications/stats`
