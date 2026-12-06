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
    args = parser.parse_args()
    repo = args.repo.resolve()
    model = args.model.resolve()
    prompt_wav = repo / "asset" / "zero_shot_prompt.wav"
    if not prompt_wav.is_file() or not (model / "cosyvoice3.yaml").is_file():
        parser.error("找不到 CosyVoice 官方示例音频或 CosyVoice 3 模型。")

    sys.path[:0] = [str(repo), str(repo / "third_party" / "Matcha-TTS")]
    import soundfile
    import torch
    import uvicorn
    from cosyvoice.cli.cosyvoice import CosyVoice3
    from fastapi import FastAPI, HTTPException, Response
    from pydantic import BaseModel, Field

    engine = CosyVoice3(str(model), fp16=torch.cuda.is_available())
    engine.add_zero_shot_spk(
        "You are a helpful assistant.<|endofprompt|>希望你以后能够做的比我还好呦。",
        str(prompt_wav),
        "kanshan-demo",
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
                    text, "", "", zero_shot_spk_id="kanshan-demo"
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
