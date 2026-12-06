"""Run the VoxCPM2 speech service in a separate Python environment."""

import argparse
import io
import json
import os
from contextlib import nullcontext
from functools import partial
from pathlib import Path
from secrets import compare_digest
from threading import Lock
from unittest.mock import patch

import soundfile
import uvicorn
from fastapi import FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, Field


DEFAULT_STYLE = (
    "A warm adult male speaking Mandarin in a calm, conversational tone. "
    "Speak a little more slowly than normal, connect the words naturally, "
    "and pause between phrases."
)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="本地 VoxCPM2 模型目录")
    parser.add_argument("--device", default="auto", help="auto、cpu、cuda 或 mps")
    parser.add_argument("--port", type=int, default=9880)
    parser.add_argument("--style", default=DEFAULT_STYLE, help="声音和语速描述")
    parser.add_argument("--reference-audio", type=Path, help="可选的已授权参考音频")
    args = parser.parse_args()

    model_dir = args.model.resolve()
    missing = [name for name in ("config.json", "model.safetensors", "audiovae.pth", "tokenizer.json")
               if not (model_dir / name).is_file()]
    if missing:
        parser.error(f"模型目录缺少文件：{', '.join(missing)}")
    with (model_dir / "config.json").open(encoding="utf-8") as config_file:
        if json.load(config_file).get("architecture") != "voxcpm2":
            parser.error("请使用 VoxCPM2 的模型目录。")
    if args.reference_audio and not args.reference_audio.is_file():
        parser.error("找不到参考音频。")

    import torch
    from voxcpm import VoxCPM

    loader = nullcontext()
    if os.name == "nt":
        from safetensors.torch import load_file
        from voxcpm.model import voxcpm2

        # PyTorch can crash when mapping the 4+ GB checkpoint on Windows.
        loader = patch.object(voxcpm2, "load_file", partial(load_file, backend="pread"))
    with loader:
        engine = VoxCPM.from_pretrained(
            str(model_dir), device=args.device, load_denoiser=False,
            local_files_only=True, optimize=False,
        )
    model_lock = Lock()
    service = FastAPI()
    style = args.style.strip()
    reference = str(args.reference_audio.resolve()) if args.reference_audio else None
    token = os.getenv("VOXCPM_TOKEN", "").strip()
    expected_authorization = f"Bearer {token}".encode() if token else None

    @service.post("/synthesize")
    def synthesize(request: SpeechRequest, authorization: str = Header(default="")):
        if expected_authorization and not compare_digest(authorization.encode(), expected_authorization):
            raise HTTPException(401, "语音服务鉴权失败。")
        text = request.text.strip()
        if not text:
            raise HTTPException(422, "请输入要朗读的内容。")
        if style:
            text = f"({style}){text}"
        with model_lock:
            torch.manual_seed(42)
            waveform = engine.generate(text=text, reference_wav_path=reference)
        if waveform.size == 0:
            raise HTTPException(422, "这段文字无法生成语音。")
        wav = io.BytesIO()
        soundfile.write(wav, waveform, engine.tts_model.sample_rate, format="WAV", subtype="PCM_16")
        return Response(wav.getvalue(), media_type="audio/wav")

    uvicorn.run(service, host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
