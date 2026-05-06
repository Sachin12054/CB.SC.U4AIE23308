import argparse
import heapq
import json
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List

import requests


DEFAULT_URL = os.getenv("NOTIFICATION_API_URL", "http://20.207.122.201/evaluation-service/notifications")
DEFAULT_LIMIT = int(os.getenv("TOP_N", "10"))
DEFAULT_TOKEN = os.getenv("NOTIFICATION_API_TOKEN", "")

TYPE_WEIGHT = {
    "placement": 3,
    "result": 2,
    "event": 1,
}


@dataclass(frozen=True)
class Notification:
    id: str
    type: str
    message: str
    timestamp: str
    read: bool


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Fetch notifications and print top-N priority items.")
    parser.add_argument("--url", default=DEFAULT_URL, help="Notifications API URL")
    parser.add_argument("--token", default=DEFAULT_TOKEN, help="Bearer token")
    parser.add_argument("--limit", type=int, default=DEFAULT_LIMIT, help="Number of items to show")
    parser.add_argument("--page", type=int, default=1, help="Page number")
    parser.add_argument("--notification_type", default="All", help="Filter by notification type")
    return parser.parse_args()


def normalize_item(item: Dict[str, Any]) -> Notification:
    return Notification(
        id=str(item.get("ID") or item.get("id") or item.get("notificationId") or ""),
        type=str(item.get("Type") or item.get("type") or "event").lower(),
        message=str(item.get("Message") or item.get("message") or item.get("title") or ""),
        timestamp=str(item.get("Timestamp") or item.get("timestamp") or item.get("createdAt") or ""),
        read=bool(item.get("isRead") if item.get("isRead") is not None else item.get("read", False)),
    )


def parse_timestamp(value: str) -> datetime:
    if not value:
        return datetime.fromtimestamp(0, tz=timezone.utc)
    cleaned = value.strip().replace(" ", "T")
    try:
        parsed = datetime.fromisoformat(cleaned)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return datetime.fromtimestamp(0, tz=timezone.utc)


def score_notification(item: Notification) -> float:
    type_score = TYPE_WEIGHT.get(item.type.lower(), 0) * 1000
    age_hours = (datetime.now(timezone.utc) - parse_timestamp(item.timestamp)).total_seconds() / 3600.0
    recency_score = max(0.0, 168.0 - min(168.0, age_hours))
    unread_bonus = 250.0 if not item.read else 0.0
    return type_score + recency_score + unread_bonus


def fetch_notifications(url: str, token: str, page: int, notification_type: str) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"limit": 50, "page": page}
    if notification_type and notification_type.lower() != "all":
        params["notification_type"] = notification_type

    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    response = requests.get(url, params=params, headers=headers, timeout=20)
    response.raise_for_status()
    payload = response.json()

    if isinstance(payload, dict):
        if isinstance(payload.get("notifications"), list):
            return payload["notifications"]
        if isinstance(payload.get("data"), dict) and isinstance(payload["data"].get("notifications"), list):
            return payload["data"]["notifications"]

    if isinstance(payload, list):
        return payload

    raise ValueError("Unexpected API response format")


def top_n_notifications(items: List[Dict[str, Any]], limit: int) -> List[Dict[str, Any]]:
    heap: List[tuple[float, Notification]] = []

    for raw in items:
      
        normalized = normalize_item(raw)
        item_score = score_notification(normalized)
        if len(heap) < limit:
            heapq.heappush(heap, (item_score, normalized))
        else:
            heapq.heappushpop(heap, (item_score, normalized))

    ranked = sorted(heap, key=lambda entry: entry[0], reverse=True)
    return [
        {
            "id": item.id,
            "type": item.type,
            "message": item.message,
            "timestamp": item.timestamp,
            "read": item.read,
            "score": round(score, 2),
        }
        for score, item in ranked
    ]


def main() -> None:
    args = parse_args()
    notifications = fetch_notifications(args.url, args.token, args.page, args.notification_type)
    ranked = top_n_notifications(notifications, args.limit)

    print(f"Top {args.limit} priority notifications")
    for index, item in enumerate(ranked, start=1):
        print(f"{index}. [{item['type'].upper()}] {item['message']} | read={item['read']} | score={item['score']} | ts={item['timestamp']}")

    print(json.dumps({"count": len(ranked), "items": ranked}, indent=2))


if __name__ == "__main__":
    main()