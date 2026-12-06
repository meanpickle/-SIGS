"""Run the local CosyVoice model in a separate Python environment."""

import argparse
import io
import sys
from pathlib import Path
from threading import Lock


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--port", type=int, default=9880)
    parser.add_argument("--speed", type=float, default=0.85, help="语速倍率（默认 0.85）")
    parser.add_argument("--reference-audio", type=Path, help="自备的音色参考 WAV")
    parser.add_argument("--reference-text", help="参考音频里说的文字")
    args = parser.parse_args()
    if not 0.5 <= args.speed <= 2.0:
        parser.error("--speed 请填 0.5 到 2.0 之间的数值。")
    reference_text = args.reference_text.strip() if args.reference_text else ""
    if bool(args.reference_audio) != bool(reference_text):
        parser.error("换音色时请同时提供 --reference-audio 和 --reference-text。")

    repo = args.repo.resolve()
    model = args.model.resolve()
    prompt_wav = args.reference_audio or repo / "asset" / "zero_shot_prompt.wav"
    prompt_text = reference_text or "希望你以后能够做的比我还好呦。"
    if not prompt_wav.is_file() or not (model / "cosyvoice3.yaml").is_file():
        parser.error("找不到参考音频或 CosyVoice 3 模型。")

    sys.path[:0] = [str(repo), str(repo / "third_party" / "Matcha-TTS")]
    import soundfile
    import torch
    import uvicorn
    from cosyvoice.cli.cosyvoice import CosyVoice3
    from fastapi import FastAPI, HTTPException, Response
    from pydantic import BaseModel, Field

    engine = CosyVoice3(str(model), fp16=torch.cuda.is_available())
    engine.add_zero_shot_spk(
        "You are a helpful assistant.<|endofprompt|>" + prompt_text,
        str(prompt_wav),
        "kanshan",
    )
    service = FastAPI()
    model_lock = Lock()

    class SpeechRequest(BaseModel):
        text: str = Field(min_length=1, max_length=12000)

    @service.post("/synthesize")
    def synthesize(request: SpeechRequest):
        text = request.text.strip()
        if not text:
            raise HTTPException(422, "请输入要朗读的内容。")
        with model_lock:
            chunks = [
                result["tts_speech"]
                for result in engine.inference_zero_shot(
                    text, "", "", zero_shot_spk_id="kanshan", speed=args.speed
                )
            ]
        if not chunks:
            raise HTTPException(422, "这段文字无法生成语音。")
        wav = io.BytesIO()
        waveform = torch.cat(chunks, dim=-1).squeeze(0).float().cpu().numpy()
        soundfile.write(wav, waveform, engine.sample_rate, format="WAV", subtype="PCM_16")
        return Response(wav.getvalue(), media_type="audio/wav")

    uvicorn.run(service, host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
