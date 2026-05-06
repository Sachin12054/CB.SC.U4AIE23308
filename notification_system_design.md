# Stage 1: Notification System REST API Design

## What This System Does

A real-time notification platform for students to receive updates about placements, events, and results instantly.

## Core Features

1. Get all notifications
2. Get single notification by ID
3. Mark notification as read
4. Delete notification
5. Get unread count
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
