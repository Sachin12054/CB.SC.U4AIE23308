# Stage 1: Notification System REST API Design

## What This System Does

A real-time notification platform for students to receive updates about placements, events, and results instantly.

## Core Features

1. Get all notifications
2. Get single notification by ID
3. Mark notification as read
4. Delete notification
6. Search and filter notifications
7. Real-time updates via WebSocket

## REST API Endpoints

### 1. Get All Notifications
```
GET /api/notifications?page=1&limit=10
```

Headers:
```json
{
  "Authorization": "Bearer {token}",
  "Content-Type": "application/json"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "n123",
        "title": "Placement Drive - TCS",
        "message": "TCS is hiring",
        "type": "placement",
        "priority": "high",
        "read": false,
        "createdAt": "2024-05-06T10:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 50
    }
  }
}
```

---

### 2. Get Single Notification
```
GET /api/notifications/{id}
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "n123",
    "title": "Placement Drive - TCS",
    "message": "TCS is hiring",
    "type": "placement",
    "priority": "high",
    "read": false,
    "createdAt": "2024-05-06T10:30:00Z"
  }
}
```

---

### 3. Mark as Read
```
PATCH /api/notifications/{id}/read
```

Body:
```json
{
  "read": true
}
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "n123",
    "read": true,
    "readAt": "2024-05-06T10:40:00Z"
  }
}
```

---

### 4. Delete Notification
```
DELETE /api/notifications/{id}
```

Response:
```
204 No Content
```

---

### 5. Get Stats
```
GET /api/notifications/stats
```

Response:
```json
{
  "success": true,
  "data": {
    "total": 45,
    "unread": 12,
    "byType": {
      "placement": 20,
      "event": 15,
      "result": 10
    }
  }
}
```

---

## Error Responses

**400 Bad Request**
```json
{
  "success": false,
  "error": "Invalid query parameters"
}
```

**401 Unauthorized**
```json
{
  "success": false,
  "error": "Invalid or expired token"
}
```

**404 Not Found**
```json
{
  "success": false,
  "error": "Notification not found"
}
```

**500 Server Error**
```json
{
  "success": false,
  "error": "Internal server error"
}
```

---

## Real-Time Updates (WebSocket)

Connect to receive live notifications:

```
ws://api.example.com/api/notifications/stream
```

**Connection:**
```json
{
  "type": "CONNECT",
  "token": "Bearer {token}"
}
```

**Server confirms connection:**
```json
{
  "type": "CONNECTED",
  "userId": "user123"
}
```

**Receive new notification:**
```json
{
  "type": "NEW_NOTIFICATION",
  "data": {
    "id": "n456",
    "title": "New Placement Drive",
    "message": "Google is hiring",
    "priority": "high"
  }
}
```

**Keep alive (every 30 seconds):**
```
Server: { "type": "PING" }
Client: { "type": "PONG" }
```

---

## Security

- Use Bearer tokens for authentication on all endpoints
- Users can only see their own notifications
- HTTPS required for all connections
- Tokens expire after 1 hour
- Rate limit: 100 requests/minute per user

---

# Stage 2: Database Design & Storage

## Database Choice: PostgreSQL

Why? Relational data (users, notifications, read status), ACID compliance, good performance for queries and pagination, JSON support for flexible metadata.

## Database Schema

```sql
-- Users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notifications table
CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200),
  message TEXT,
  type VARCHAR(50), -- placement, event, result, general
  priority VARCHAR(20), -- high, medium, low
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Track read status per user
CREATE TABLE user_notifications (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  notification_id INT REFERENCES notifications(id),
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  UNIQUE(user_id, notification_id)
);

-- Indexes for performance
CREATE INDEX idx_user_notif_user ON user_notifications(user_id);
CREATE INDEX idx_user_notif_read ON user_notifications(is_read);
CREATE INDEX idx_notif_type ON notifications(type);
CREATE INDEX idx_notif_created ON notifications(created_at DESC);
```

## Scalability Problems & Solutions

**Problem 1: Slow pagination with large data**
- Solution: Use indexes on created_at, add caching for recent notifications

**Problem 2: Many read/unread updates**
- Solution: Cache unread count in Redis, batch update queries

**Problem 3: Large text search is slow**
- Solution: Add full-text search index, use ILIKE with indexes

**Problem 4: Database gets too slow as rows increase**
- Solution: Archive old notifications (>6 months), partition by date

## SQL Queries

```sql
-- Get all notifications for user
SELECT n.id, n.title, n.message, n.type, n.priority, un.is_read, n.created_at
FROM notifications n
JOIN user_notifications un ON n.id = un.notification_id
WHERE un.user_id = $1
ORDER BY n.created_at DESC
LIMIT $2 OFFSET $3;

-- Get single notification
SELECT * FROM notifications WHERE id = $1;

-- Mark as read
UPDATE user_notifications
SET is_read = TRUE, read_at = CURRENT_TIMESTAMP
WHERE user_id = $1 AND notification_id = $2;

-- Delete notification
DELETE FROM user_notifications
WHERE user_id = $1 AND notification_id = $2;

-- Get unread count
SELECT COUNT(*) FROM user_notifications
WHERE user_id = $1 AND is_read = FALSE;

-- Get stats
SELECT 
  COUNT(*) as total,
  SUM(CASE WHEN is_read = FALSE THEN 1 ELSE 0 END) as unread
FROM user_notifications
WHERE user_id = $1;

-- Search notifications
SELECT n.id, n.title, n.message, n.type, un.is_read
FROM notifications n
JOIN user_notifications un ON n.id = un.notification_id
WHERE un.user_id = $1 
  AND (n.title ILIKE $2 OR n.message ILIKE $2)
ORDER BY n.created_at DESC
LIMIT $3 OFFSET $4;
```

---

## Summary

# Stage 3: Query Performance and Fixes

Is this query accurate?

```
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt ASC;
```

- The query is correct logically only if your `notifications` table stores a row per (student, notification) including `studentID` and `isRead`. In many designs we separate notifications and per-user state; if you use a `user_notifications` table (recommended), the query should be against that table.

Why is it slow?

- With millions of rows a full table scan is expensive (O(N)).
- If there is no index on the filtering columns (`studentID`, `isRead`) the database must check every row.
- Even with a single-column index, sorting by `createdAt` can require extra work if the index doesn't match the filter and ORDER requirements.

What to change (practical fixes):

- Add a composite index that matches the WHERE and ORDER usage:

```sql
CREATE INDEX idx_user_isread_createdat ON notifications(studentID, isRead, createdAt DESC);
```

- Better: if `isRead` is mostly true and you query only unread rows, use a partial index (Postgres):

```sql
CREATE INDEX idx_unread_by_user ON notifications(studentID, createdAt DESC) WHERE isRead = false;
```

- If you store per-user state in `user_notifications`, put indexes there instead:

```sql
CREATE INDEX idx_un_notif_user_read_created ON user_notifications(user_id, is_read, notification_id);
```

Computation cost (big-O):

- Without index: O(N) scan (N = total notifications) per query.
- With appropriate index: O(log N + M) where M = unread rows for that user (usually small).

Is adding indexes on every column effective?

- No. Indexes speed up reads but slow down writes (every insert/update must maintain indexes) and consume space.
- Adding an index per column is overkill; instead add targeted composite or partial indexes that match real queries.

Query: Find all students who got a placement notification in the last 7 days

Assuming `notifications` has `notification_type` and `created_at`, and `user_notifications` maps notifications to users:

```sql
SELECT DISTINCT un.user_id
FROM notifications n
JOIN user_notifications un ON n.id = un.notification_id
WHERE n.notification_type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days';
```

Notes / Recommendations:

- If you expect very large volume, partition `notifications` by date (monthly) and keep `user_notifications` sharded/indexed by user.
- Cache unread counts in Redis to avoid expensive COUNT queries.
- Use cursor-based pagination for listing rather than OFFSET.

---

# Stage 4: Reducing DB Load on Page Loads

Problem: The frontend fetches full notification lists on every page load for every student. This results in many heavy DB reads and a poor UX.

Quick solutions (recommended order):

1) Send only what the client needs on load
- Return a small payload: unread count and the latest 5 notifications. Load full lists only when user opens the notifications panel.
- Tradeoff: simpler implementation; reduces load dramatically. Slightly more client-side logic.

2) Cache unread counts and recent items in Redis
- Store `unread_count:{user_id}` and `recent_notifications:{user_id}`. Invalidate on create/read/delete.
- Tradeoff: extra infrastructure and eventual consistency window (milliseconds to seconds).

3) Push updates via WebSocket (real-time)
- Use WebSocket to push new notifications and unread count updates. The client shows latest info without hitting DB on page load.
- Tradeoff: keeps persistent connections; need to manage scale (use Redis Pub/Sub or message broker + horizontally scalable WS gateways).

4) Use read-replica(s) for read-heavy traffic
- Offload read queries to replicas so the primary handles writes. Use replicas for paginated lists and search.
- Tradeoff: replica lag may show slightly stale data. Adds operational complexity.

5) Precompute or materialize heavy queries
- Use materialized views or background jobs to compute expensive aggregates (per-user stats) periodically.
- Tradeoff: data may be slightly stale depending on refresh cadence; reduces per-request work.

6) Client-side lazy loading & cursor pagination
- Use cursor-based pagination and load more on scroll or on-demand when user opens notifications list.
- Tradeoff: requires frontend changes but reduces DB load and avoids OFFSET penalties.

7) Rate limit and debounce client requests
- Debounce repeated requests from the client and rate-limit endpoints to prevent spikes.
- Tradeoff: temporarily blocks abusive clients; needs clear error handling.

Operational notes:

- Invalidation: Ensure Redis keys are invalidated/updated when notifications are created, marked read, or deleted.
- Monitoring: Track cache hit ratio, WS connection counts, DB replicas lag, and request latency.
- Cost vs complexity: start with client payload reduction + Redis caching + WS push. Add replicas/materialized views only if needed.

Implementation blueprint (minimal):

- On page load API: `GET /api/notifications/summary` returns `{ unreadCount, recent: [] }` (serve from Redis if available).
- When new notification arrives: push via WS to connected client and increment `unread_count:{user_id}` in Redis.
- When user opens list: client requests `GET /api/notifications?limit=20&cursor=...` which hits read-replica or DB if not cached.

This combination reduces per-page-load DB reads to near-zero for most users while keeping data timely.

## Local Backend Steps

1. Create the PostgreSQL database `notification_system`.
2. Run the schema from `backend/schema.sql`.
3. Copy `backend/.env.example` to `backend/.env` and set your PostgreSQL password.
4. Start the backend with `npm run dev` inside `backend/`.
5. Start the frontend with `npm run dev` inside `frontend/`.
6. Open `http://localhost:3000`, paste a bearer token if you want auth on the backend, and load notifications.

---

# Stage 7: React Frontend

Goal: build a responsive React app that shows all notifications and a priority inbox on separate pages.

Approach:
- React + Vite frontend running on `http://localhost:3000`.
- Pages: Dashboard, All Notifications, Priority Inbox.
- Query params: `limit`, `page`, `notification_type`.
- API call uses the provided notifications endpoint and bearer token input.
- Priority inbox sorts by type weight first and recency next.

UI notes:
- Responsive layout for desktop and mobile.
- Simple cards, filters, and navigation.
- No backend is required to start the UI build; the page reads from the API when a token is supplied.
- In local development use the Vite proxy path `/api/notifications` to avoid browser CORS issues.
- If the API returns 401, the token must be pasted before loading data.


- **Database:** PostgreSQL for reliability and scalability
- **Schema:** 3 main tables with proper relationships
- **Indexes:** On frequently queried columns for speed
- **Caching:** Redis for real-time stats and recent data
- **Scalability:** Archive old data, use batch operations, implement caching

---

# Stage 6: Priority Inbox Implementation

Goal: show top-N most important unread notifications where importance = type weight + recency.

Approach:
- Type weights: Placement = 3, Result = 2, Event = 1.
- Recency bonus: notifications in the last 7 days get extra score proportional to freshness.
- Score formula (example): score = type_weight * 1000 + max(0, 168 - age_hours)  (168 hours = 7 days).

Efficient maintenance:
- For streaming or large lists use a min-heap (size N) to keep top-N while scanning: O(M log N) time and O(N) memory (M = total items fetched).
- For production keep a per-user sorted set in Redis (`ZADD user:top:N score id`), trim to N (`ZREMRANGEBYRANK`) — reads are O(log N) and returns top-N quickly.

I added a runnable helper script at `stage6/main.py` that fetches notifications from the provided API, computes scores with a heap, and prints the top-N entries.

Usage:

```
cd stage6
python main.py --limit 10 --token "<token>"
```

Notes:
- The script is resilient to common JSON shapes (fields like `ID`/`id`, `Type`/`type`, `Timestamp`/`createdAt`).
- In production prefer streaming + Redis sorted sets to maintain top-N efficiently as new notifications arrive.

