"""One private llama.cpp worker per running household, shared by all its tabs."""
import asyncio
import contextlib
import os
import platform
import secrets
import socket
import subprocess
import sys

import httpx

from .config import ROOT

MODEL_DIR = ROOT / "runtime" / "intelligence"
WEIGHTS = MODEL_DIR / "Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
MODEL_ID = "kanshan-local"


class LocalModel:
    def __init__(self):
        self.process = None
        self.client = None
        self.lock = asyncio.Lock()
        self.token = secrets.token_urlsafe(32)
        self.ready = False

    def binary(self):
        if sys.platform == "win32":
            native=os.environ.get("PROCESSOR_ARCHITEW6432","") or os.environ.get("PROCESSOR_ARCHITECTURE","")
            target="windows-arm64" if "ARM64" in native.upper() else "windows-x64"
            return MODEL_DIR / target / "llama-server.exe"
        if sys.platform == "darwin" and platform.machine() == "arm64":
            return MODEL_DIR / "mac-arm64" / "llama-server"
        return None

    def available(self):
        exe = self.binary()
        return bool(exe and exe.is_file() and WEIGHTS.is_file())

    def state(self):
        if self.ready and self.process and self.process.poll() is None:
            return "ready"
        return "available" if self.available() else "unavailable"

    async def _close(self):
        self.ready = False
        if self.client:
            await self.client.aclose()
            self.client = None
        if self.process and self.process.poll() is None:
            with contextlib.suppress(ProcessLookupError):
                self.process.terminate()
            try:
                await asyncio.to_thread(self.process.wait, timeout=3)
            except subprocess.TimeoutExpired:
                self.process.kill()
                await asyncio.to_thread(self.process.wait)
        self.process = None

    async def close(self):
        async with self.lock:
            await self._close()

    async def ensure_ready(self):
        async with self.lock:
            if self.state() == "ready":
                return
            if not self.available():
                raise RuntimeError("缺少适用的本地模型或推理程序")
            await self._close()
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            binary = self.binary()
            args = [str(binary), "-m", str(WEIGHTS), "--host", "127.0.0.1",
                    "--port", str(port), "--alias", MODEL_ID, "--api-key", self.token,
                    "--offline", "--no-webui", "-c", "4096", "-np", "1", "-t", "4",
                    "--no-warmup"]
            kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW} if sys.platform == "win32" else {}
            # PyInstaller adjusts loader paths. Use the worker's own libraries.
            env = os.environ.copy()
            for name in ("DYLD_LIBRARY_PATH", "DYLD_FALLBACK_LIBRARY_PATH", "LD_LIBRARY_PATH"):
                env.pop(name, None)
            self.process = subprocess.Popen(
                args, cwd=str(binary.parent), env=env, stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL, **kwargs)
            self.client = httpx.AsyncClient(base_url="http://127.0.0.1:"+str(port),
                headers={"Authorization": "Bearer "+self.token}, trust_env=False, timeout=120)
            try:
                for _ in range(300 if sys.platform=="win32" else 160):
                    if self.process.poll() is not None:
                        raise RuntimeError("本地推理程序未能启动")
                    try:
                        response = await self.client.get("/v1/models", timeout=.75)
                        if response.is_success and any(x.get("id")==MODEL_ID for x in response.json().get("data", [])):
                            self.ready = True
                            return
                    except (httpx.HTTPError, ValueError):
                        pass
                    await asyncio.sleep(.2)
                raise TimeoutError("本地模型加载超时")
            except BaseException:
                await self._close()
                raise

    async def answer(self, messages):
        await self.ensure_ready()
        response = await self.client.post("/v1/chat/completions", json={
            "model": MODEL_ID, "messages": messages, "max_tokens": 240,
            "temperature": .55, "top_p": .88, "repeat_penalty": 1.08})
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"].strip()

local_model = LocalModel()
