import logging

import httpx
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from .config import SPEECH_SERVICE_TOKEN, SPEECH_SERVICE_URL

router = APIRouter()
logger = logging.getLogger(__name__)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)


@router.get("/api/speech/status")
def speech_status():
    return {"enabled": bool(SPEECH_SERVICE_URL)}


@router.post("/api/speech")
async def synthesize_speech(request: SpeechRequest):
    if not SPEECH_SERVICE_URL:
        raise HTTPException(503, "本地语音合成未配置。")
    text = request.text.strip()
    if not text:
        raise HTTPException(422, "请输入要朗读的内容。")
    headers = {"Authorization": f"Bearer {SPEECH_SERVICE_TOKEN}"} if SPEECH_SERVICE_TOKEN else None
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=2), trust_env=False) as client:
            audio = await client.post(SPEECH_SERVICE_URL, json={"text": text}, headers=headers)
            audio.raise_for_status()
            if not audio.content.startswith(b"RIFF") or audio.content[8:12] != b"WAVE":
                raise ValueError("Speech service returned invalid WAV audio")
    except (httpx.HTTPError, ValueError) as error:
        logger.warning("语音合成失败：%s", type(error).__name__)
        raise HTTPException(502, "本地语音合成暂不可用。") from error
    return Response(audio.content, media_type="audio/wav", headers={"Cache-Control": "no-store"})
