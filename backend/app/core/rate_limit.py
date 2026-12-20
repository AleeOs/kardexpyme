from collections import deque
from threading import Lock
from time import monotonic

from fastapi import Request


class SlidingWindowRateLimiter:
    """Limitador de peticiones por ventana deslizante seguro para hilos."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = Lock()
        self._checks = 0

    def is_allowed(self, key: str) -> tuple[bool, int]:
        now = monotonic()
        cutoff = now - self._window_seconds

        with self._lock:
            self._checks += 1
            if self._checks % 500 == 0:
                self._evict_stale(cutoff)

            bucket = self._hits.get(key)
            if bucket is None:
                bucket = deque()
                self._hits[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                retry_after = max(1, int(bucket[0] + self._window_seconds - now) + 1)
                return False, retry_after

            bucket.append(now)
            return True, 0

    def _evict_stale(self, cutoff: float) -> None:
        stale_keys = [k for k, q in self._hits.items() if not q or q[-1] <= cutoff]
        for key in stale_keys:
            del self._hits[key]


def extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"