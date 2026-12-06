import logging

import httpx
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from .config import COSYVOICE_TOKEN, COSYVOICE_URL

router = APIRouter()
logger = logging.getLogger(__name__)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)


@router.get("/api/speech/status")
def speech_status():
    return {"enabled": bool(COSYVOICE_URL)}


@router.post("/api/speech")
async def synthesize_speech(request: SpeechRequest):
    if not COSYVOICE_URL:
        raise HTTPException(503, "本地语音合成未配置。")
    text = request.text.strip()
    if not text:
        raise HTTPException(422, "请输入要朗读的内容。")
    try:
        headers = {"Authorization": f"Bearer {COSYVOICE_TOKEN}"} if COSYVOICE_TOKEN else {}
        async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=5), trust_env=False) as client:
            audio = await client.post(COSYVOICE_URL, json={"text": text}, headers=headers)
            audio.raise_for_status()
            if not audio.content.startswith(b"RIFF") or audio.content[8:12] != b"WAVE":
                raise ValueError("CosyVoice returned invalid WAV audio")
    except (httpx.HTTPError, ValueError) as error:
        logger.warning("CosyVoice 合成失败：%s", type(error).__name__)
        raise HTTPException(502, "本地语音合成暂不可用。") from error
    return Response(audio.content, media_type="audio/wav", headers={"Cache-Control": "no-store"})
