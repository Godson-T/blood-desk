"""Simple in-memory SSE broadcaster for real-time alerts."""
import asyncio
import json
from typing import List


class SSEBroadcaster:
    def __init__(self):
        self._clients: List[asyncio.Queue] = []
        self._history: List[dict] = []

    async def publish(self, event: dict):
        self._history.append(event)
        if len(self._history) > 200:
            self._history = self._history[-100:]
        dead = []
        for q in self._clients:
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                dead.append(q)
        for q in dead:
            self._clients.remove(q)

    async def listen(self):
        q: asyncio.Queue = asyncio.Queue(maxsize=50)
        self._clients.append(q)
        try:
            # Tell the client the connection is live immediately.
            yield "event: connected\ndata: {}\n\n"
            while True:
                msg = await q.get()
                yield f"data: {json.dumps(msg)}\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            if q in self._clients:
                self._clients.remove(q)

    @property
    def history(self):
        return self._history


broadcaster = SSEBroadcaster()
