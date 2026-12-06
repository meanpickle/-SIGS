import asyncio
import time
from .config import IDLE_SECONDS

class ProactiveEngine:
    def __init__(self):
        self.touch()
        self.do_not_disturb=False

    def touch(self):
        self.last_interaction_time=time.monotonic()

    async def run(self, try_greeting):
        while True:
            await asyncio.sleep(min(5,IDLE_SECONDS))
            if not self.do_not_disturb and time.monotonic()-self.last_interaction_time >= IDLE_SECONDS:
                await try_greeting()

