# CB.SC.U4AIE23308 - Campus Notification System

A complete multi-stage notification system with API design, database optimization, real-time capabilities, queue architecture, Python priority tool, and Material UI frontend.

## Overview

This project implements a comprehensive notification system for campus placements and events with 7 stages:

- **Stage 1:** REST API Design with security and real-time support
- **Stage 2:** PostgreSQL database schema with optimization
- **Stage 3:** Query optimization analysis with indexes
- **Stage 4:** Caching strategy and read-replica architecture
- **Stage 5:** Async queue-based processing with retry logic
- **Stage 6:** Python priority computation tool using heapq
- **Stage 7:** React frontend with Material UI

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 18+
- Python 3.8+

### 1. Setup Backend

```bash
cd backend
npm install
# Create .env file with:
# PORT=4000
# DB_HOST=localhost
# DB_PORT=5432
# DB_USER=postgres
# DB_PASSWORD=your_password
# DB_NAME=notification_system
npm run dev
```

Backend runs on `http://localhost:4000`

### 2. Setup Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:3000` with proxy to backend

### 3. Run Stage 6 Python Tool

```bash
cd stage6
pip install -r requirements.txt
python main.py --limit=10 --url="http://localhost:4000/api/notifications" --token="Bearer any-token"
```

## Technologies

- **Backend:** Express.js, PostgreSQL, Node.js
- **Frontend:** React 18, Vite, Material UI v5
- **Priority Tool:** Python with heapq algorithm
- **Authentication:** Bearer token validation
- **Build:** Vite for bundling, nodemon for dev reload

## API Endpoints

All endpoints require `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/notifications` | List notifications (paginated, filterable, searchable) |
| GET | `/api/notifications/:id` | Get single notification |
| PATCH | `/api/notifications/:id/read` | Mark notification as read |
| DELETE | `/api/notifications/:id` | Delete notification |
| GET | `/api/notifications/stats` | Get notification statistics |
| GET | `/api/health` | Health check |

### Query Parameters
- `limit` - Results per page (default: 10)
- `page` - Page number (default: 1)
- `notification_type` - Filter by type (placement, result, event)
- `q` - Search query (searches title and message)

## Project Structure

```
backend/               # Express API server
  server.js           # Main API implementation
  schema.sql          # PostgreSQL DDL
  package.json        # Dependencies
  .env               # Database credentials

frontend/             # React application
  src/
    App.jsx          # Main component with Material UI
    main.jsx         # React entry point
  vite.config.js     # Dev server proxy config
  package.json       # Dependencies

stage6/              # Python priority tool
  main.py            # heapq implementation
  requirements.txt   # Python dependencies

stage7/              # Organized frontend submission
  src/
  package.json
  vite.config.js

scripts/             # Alternative implementations
  priority.js        # Node.js version

notification_system_design.md  # Complete 7-stage documentation
```

## Key Features

### Frontend
- ✅ Dark/Light mode toggle
- ✅ Real-time pagination
- ✅ Full-text search on title and message
- ✅ Type-based filtering (placement, result, event)
- ✅ Priority inbox with scoring algorithm
- ✅ Unread badge and statistics
- ✅ Material UI components

### Backend
- ✅ PostgreSQL with indexes for O(log N) queries
- ✅ Composite index optimization
- ✅ Pagination with metadata (totalPages, currentPage)
- ✅ Bearer token authentication
- ✅ CORS enabled
- ✅ Automatic database initialization and seeding

### Python Tool
- ✅ Priority scoring: type weight (placement=3, result=2, event=1)
- ✅ Recency bonus (7-day window)
- ✅ Top-N computation using heapq
- ✅ Dynamic API integration
- ✅ JSON and human-readable output

## Database Schema

### users
```sql
id SERIAL PRIMARY KEY
email VARCHAR(255) UNIQUE NOT NULL
name VARCHAR(255) NOT NULL
created_at TIMESTAMP
```

### notifications
```sql
id SERIAL PRIMARY KEY
title VARCHAR(200) NOT NULL
message TEXT NOT NULL
type VARCHAR(50) NOT NULL
priority VARCHAR(20) NOT NULL
created_at TIMESTAMP
```

### user_notifications
```sql
id SERIAL PRIMARY KEY
user_id INT REFERENCES users(id)
notification_id INT REFERENCES notifications(id)
is_read BOOLEAN DEFAULT FALSE
read_at TIMESTAMP
UNIQUE(user_id, notification_id)
```

## Priority Scoring Algorithm

Notifications are ranked by:
1. **Type Weight:** Placement (3) > Result (2) > Event (1)
2. **Recency:** Bonus for notifications within 7 days
3. **Unread Status:** Additional bonus for unread items

Used in both Stage 6 (Python) and Stage 7 (React frontend)

## Production Considerations

### Query Optimization (Stage 3)
- Composite index on `(user_id, is_read, created_at DESC)`
- Separate index on `notification_type` for filtering
- Query complexity: O(log N + M) where N = total rows, M = result set

### Caching Strategy (Stage 4)
- Redis cache for frequently accessed notifications
- 5-minute TTL on unread counts
- Cache invalidation on PATCH/DELETE operations

### Async Processing (Stage 5)
- RabbitMQ/Kafka queue for notification delivery
- DLQ for failed messages with exponential backoff retry
- Worker processes for high-volume scenarios

## Testing

### Test with API client (Postman/Insomnia)

```bash
# Get notifications
GET http://localhost:4000/api/notifications
Authorization: Bearer test-token
```

### Test Search
```bash
GET http://localhost:4000/api/notifications?q=placement&limit=5
```

### Test Type Filter
```bash
GET http://localhost:4000/api/notifications?notification_type=placement&page=1
```

## Deployment

Backend can be deployed to any Node.js hosting (Heroku, AWS, DigitalOcean, etc.)  
Frontend can be deployed to any static hosting (Vercel, Netlify, GitHub Pages, etc.)  
Database should use managed PostgreSQL service (AWS RDS, Azure Database, Supabase, etc.)

## Development Notes

- Backend auto-seeds 3 test notifications on first run
- Frontend auto-connects with proxy (no manual CORS needed)
- Material UI theme switches persist in localStorage
- All API responses are paginated with metadata
- Token validation is required on all endpoints (customize as needed)

## License

Educational project for Amrita Vishwa Vidyapeetham

---

**Project ID:** CB.SC.U4AIE23308  
**Author:** Sachin12054  
**Repository:** https://github.com/Sachin12054/CB.SC.U4AIE23308
