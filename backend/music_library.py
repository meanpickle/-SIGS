"""Import personal audio into the active household's local SQLite data directory."""
import hashlib
import os
import re
import tempfile
from pathlib import Path

from fastapi import APIRouter,HTTPException,Request
from fastapi.responses import FileResponse
from . import database as db
from .config import DB_PATH

router=APIRouter()
MIMES={"mp3":"audio/mpeg","m4a":"audio/mp4","wav":"audio/wav","ogg":"audio/ogg","flac":"audio/flac"}
LIMIT=64*1024*1024

def looks_like_audio(extension,header):
    return {"mp3":header.startswith(b"ID3") or (len(header)>1 and header[0]==255 and header[1]&224==224),
            "m4a":header[4:8]==b"ftyp","wav":header[:4]==b"RIFF" and header[8:12]==b"WAVE",
            "ogg":header[:4]==b"OggS","flac":header[:4]==b"fLaC"}.get(extension,False)

def user_tracks():
    return [dict(id=r["id"],category="song",title=r["title"],url="/api/library/audio/"+r["id"],
                 credit="我的音乐 · 本机导入") for r in db.rows("SELECT id,title FROM local_tracks ORDER BY rowid DESC")]

@router.post("/api/library/import")
async def import_audio(request:Request,name:str):
    filename=Path(name.replace(chr(92),"/")).name
    ext=Path(filename).suffix.lower().lstrip(".")
    title=Path(filename).stem.strip()[:120]
    if ext not in MIMES or not title:raise HTTPException(415,"支持 MP3、M4A、WAV、OGG 和 FLAC 音频。")
    folder=DB_PATH.parent/"music"
    folder.mkdir(parents=True,exist_ok=True)
    size=0
    digest=hashlib.sha256()
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as tmp:
        dest=Path(tmp.name)
    try:
        with dest.open("wb") as out:
            async for chunk in request.stream():
                size+=len(chunk)
                if size>LIMIT:raise HTTPException(413,"每首歌曲最多 64 MB。")
                out.write(chunk)
                digest.update(chunk)
        with dest.open("rb") as f:header=f.read(16)
        if not looks_like_audio(ext,header):raise HTTPException(415,"文件内容与音频格式不符。")
        ident=digest.hexdigest()
        with db.connection() as con:
            old=con.execute("SELECT title FROM local_tracks WHERE id=?",(ident,)).fetchone()
            if old:return {"id":ident,"title":old["title"],"existing":True}
            os.replace(dest,folder/(ident+"."+ext))
            con.execute("INSERT INTO local_tracks(id,title,ext) VALUES(?,?,?)",(ident,title,ext))
        return {"id":ident,"title":title,"existing":False}
    finally:
        dest.unlink(missing_ok=True)

@router.get("/api/library/audio/{ident}")
def audio(ident:str):
    if not re.fullmatch(r"[0-9a-f]{64}",ident): raise HTTPException(404)
    row=db.rows("SELECT ext FROM local_tracks WHERE id=?",(ident,))
    if not row: raise HTTPException(404)
    ext=row[0]["ext"]
    path=DB_PATH.parent/"music"/(ident+"."+ext)
    if not path.is_file():raise HTTPException(404,"本地音频文件已被移走。")
    return FileResponse(path,media_type=MIMES[ext])
