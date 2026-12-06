import asyncio
import json
from contextlib import asynccontextmanager, suppress
from urllib.parse import urlsplit
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from . import database as db, fast_track as fast, agent_core as agent
from .config import ROOT
from .proactive_engine import ProactiveEngine
from .music_library import router as music_router
from .knowledge_search import router as knowledge_router
from .speech import router as speech_router

ALLOWED={"127.0.0.1","localhost","[::1]","::1","testserver"}
def local_origin(origin):
    if not origin: return True
    try: return urlsplit(origin).hostname in ALLOWED
    except ValueError: return False

class Household:
    def __init__(self):
        self.clients={"elder":set(),"child":set()}
        self.locks={}
        self.voice=set()
        self.playing=set()
        self.generation=0
        self.history=[]
        self.task=None
        self.clock=ProactiveEngine()
        self.view=agent.menu("王阿姨，您好呀。今天想听点什么，或和我聊一会儿？")

    async def send(self,ws,packet):
        lock=self.locks.get(ws)
        if not lock: return
        try:
            async with lock:
                await asyncio.wait_for(ws.send_json(packet),2)
        except (OSError,RuntimeError,asyncio.TimeoutError,WebSocketDisconnect):
            self.remove(ws)

    def remove(self,ws):
        for peers in self.clients.values(): peers.discard(ws)
        self.playing.discard(ws)
        self.voice.discard(ws)
        self.locks.pop(ws,None)

    async def broadcast(self,role,packet):
        await asyncio.gather(*(self.send(ws,packet) for ws in tuple(self.clients[role])))

    async def render(self,view):
        view={**view, "pending_reminder": None if fast.active() else db.pending_reminder()}
        self.view=view
        if view["ui_card"]["card_type"]!="MEDIA_PLAYER": self.playing.clear()
        await self.broadcast("elder",view)

    async def feed(self,kind,data):
        await self.broadcast("child",dict(type="CHILD_FEED_UPDATE",feed_type=kind,data=data))

    def cancel(self):
        self.generation+=1
        if self.task and not self.task.done(): self.task.cancel()
        self.task=None

    def busy(self):
        return self.clock.do_not_disturb or bool(self.voice or self.playing or fast.active() or db.pending_reminder() or (self.task and not self.task.done()))

    async def greet(self):
        if not self.clients["elder"] or self.busy(): return False
        self.clock.touch()
        view=agent.menu("王阿姨，来喝杯茶吧。听段评书，还是给老朋友挑首歌？")
        view["tea"]=True
        await self.render(view)
        return True

    async def announced(self,event):
        self.cancel()
        self.voice.clear()
        self.playing.clear()
        await asyncio.gather(self.render(fast.render(event)),self.broadcast("child",fast.packet(event)))

    async def chat(self,text):
        self.cancel()
        if text.strip("。！？ ，") in ("换个话题","我们换个话题","重新开始聊天"):
            self.history.clear()
        generation=self.generation
        def valid(): return self.generation==generation and not fast.active()
        async def slow():
            try:
                view=await agent.converse(text,self.feed,valid,list(self.history),self.view.get("ui_card"))
                if valid():
                    keep,share=agent.privacy(text)
                    if keep:
                        self.history.append(dict(question=text,answer=view["speech_text"],shared=share and all(t["shared"] for t in self.history)))
                        self.history=self.history[-6:]
                    await self.render(view)
            except asyncio.CancelledError: raise
            except Exception:
                if valid(): await self.render(agent.frame("idle","这次没有处理好。您可以再说一遍，或点下面的节目。"))
        self.task=asyncio.create_task(slow())

    async def snapshot(self,role,ws):
        if role=="child":
            data=db.records(True)
            # Health hints shared with family disclose no symptom transcript.
            data["memories"]=[dict(id=r["id"],category=r["category"],created_at=r["created_at"]) for r in data["memories"]]
            data["reminders"]=db.rows("SELECT * FROM reminders ORDER BY id DESC LIMIT 30")
            data["events"]=db.rows("SELECT * FROM sos_events ORDER BY id DESC LIMIT 20")
            await self.send(ws,dict(type="SNAPSHOT",**data))
        else:
            await self.send(ws,dict(type="SETTINGS",dnd=self.clock.do_not_disturb))
            await self.send(ws,self.view)
        active=fast.active()
        if active and role=="child": await self.send(ws,fast.packet(active))

house=Household()

def reminder_view(row):
    f=agent.frame("concerned","王阿姨，您设的用药提醒到了。可以按自己的用药安排核对一下。","REMINDER","用药提醒",reminder_id=row["id"])
    f["ui_card"]["buttons"]=[dict(label="我已确认",action="CONFIRM_REMINDER")]
    return f

@asynccontextmanager
async def lifespan(app):
    db.init()
    house.clock.do_not_disturb=db.setting("dnd")=="1"
    if fast.active(): house.view=fast.render(fast.active())
    elif db.pending_reminder(): house.view=reminder_view(db.pending_reminder())
    task=asyncio.create_task(house.clock.run(house.greet))
    yield
    house.cancel()
    await agent.local_model.close()
    task.cancel()
    with suppress(asyncio.CancelledError): await task

app=FastAPI(title="看山伴老 · 本机双屏",lifespan=lifespan)
app.include_router(music_router)
app.include_router(knowledge_router)
app.include_router(speech_router)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost","[::1]","testserver"])

@app.middleware("http")
async def origin_guard(req,next_handler):
    if req.method!="GET" and not local_origin(req.headers.get("origin")): return Response(status_code=403)
    return await next_handler(req)

@app.get("/api/status")
def status():
    local=agent.local_model.state()
    return {"app":"kanshan-banlao","version":"2.0","dnd":house.clock.do_not_disturb,
        "model":"configured" if agent.MODEL_READY else "local" if local!="unavailable" else "rules",
        "local_model":local,"cloud_model":agent.model_detail()}

@app.get("/api/model")
def model_info():
    return agent.model_detail()

@app.post("/api/model/test")
async def model_test():
    if not agent.MODEL_READY:
        raise HTTPException(503,"未配置云端模型。请在 .env 中填写 LLM_BASE_URL、LLM_API_KEY 和 LLM_MODEL。")
    ok,reply=await agent.selftest()
    if not ok:
        raise HTTPException(502,reply)
    return {"ok":True,"reply":reply,"detail":agent.model_detail()}

@app.post("/api/demo/trigger_proactive")
async def proactive():
    if not await house.greet(): raise HTTPException(409,"请先连接长辈端、结束当前互动或关闭免打扰。")
    return {"ok":True}

@app.post("/api/demo/trigger_reminder")
async def reminder():
    if not house.clients["elder"] or house.clock.do_not_disturb or fast.active() or house.playing or house.voice or (house.task and not house.task.done()):
        raise HTTPException(409,"请先连接长辈端、关闭免打扰或结束当前互动。")
    row=db.reminder()
    house.clock.touch()
    await house.render(reminder_view(row))
    await house.feed("REMINDER",row)
    return {"ok":True,"id":row["id"]}

@app.post("/api/demo/reset")
async def reset(body:dict):
    if body.get("confirm")!="RESET": raise HTTPException(400,"需要确认清除本机演示记录。")
    house.cancel()
    db.reset()
    house.history.clear()
    house.clock.do_not_disturb=False
    house.clock.touch()
    house.voice.clear()
    house.playing.clear()
    await house.broadcast("elder",dict(type="SETTINGS",dnd=False))
    await house.render(agent.menu("王阿姨，您好呀。今天想听点什么？"))
    for ws in tuple(house.clients["child"]): await house.snapshot("child",ws)
    return {"ok":True}

@app.get("/api/export/memories")
def export_memories(format:str="md",scope:str="elder"):
    if format not in ("md","json") or scope not in ("elder","family"): raise HTTPException(400,"导出参数无效。")
    data=db.records(scope=="family")
    if scope=="family":
        for m in data["memories"]:
            if m["category"]=="health_clue":
                m["source_quote"]=None
                m["content"]="家人关怀提示：下次通话，问问最近休息得怎么样。"
    if format=="json":
        content=json.dumps(data,ensure_ascii=False,indent=2)
    else:
        lines=["# 看山伴老 · "+("个人记忆" if scope=="elder" else "家庭分享集"),"","## 人生故事集",""]
        if not data["life_stories"]: lines+=["尚无故事。",""]
        for r in data["life_stories"]:
            lines+=["### "+r["title"],r["summary"],"讲述原话："+str(r["source_quote"] or "—"),"通话引子："+str(r["chat_prompt"] or "—"),""]
        lines+=["## 记忆与偏好",""]
        if not data["memories"]: lines+=["尚无记录。"]
        for r in data["memories"]:
            lines+=[r["created_at"]+" UTC · "+r["category"]+" · "+r["content"],"原话："+str(r["source_quote"] or "未分享"),""]
        content="\n".join(lines)
    return Response(content,media_type="application/json" if format=="json" else "text/markdown; charset=utf-8",
                    headers={"Content-Disposition":'attachment; filename="kanshan-'+scope+'.'+format+'"',"Cache-Control":"no-store"})

async def receive(ws,role,m):
    t=m.get("type")
    if role=="child":
        step={"SOS_RECEIPT":("SENT","DELIVERED"),"SOS_ACK":("DELIVERED","ACKNOWLEDGED"),"SOS_RESOLVE":("ACKNOWLEDGED","RESOLVED")}.get(t)
        if step and type(m.get("event_id")) is int:
            name=str(m.get("handler_name") or "家人")[:24] if t=="SOS_ACK" else None
            event=fast.transition(m["event_id"],*step,name)
            if event:
                await asyncio.gather(house.render(fast.render(event)),house.broadcast("child",fast.packet(event)))
                if event["status"]=="RESOLVED" and db.pending_reminder():
                    await house.render(reminder_view(db.pending_reminder()))
        return
    house.clock.touch()
    text=m.get("text","")
    if not isinstance(text,str) or len(text)>3000: return
    if t=="SOS_TRIGGER" or (t=="USER_MESSAGE" and fast.check_fast_track(text)):
        event=fast.trigger("BUTTON" if t=="SOS_TRIGGER" else "KEYWORD","长辈按下了一键求助" if t=="SOS_TRIGGER" else next(w for w in fast.RISK_WORDS if w in text))
        await house.announced(event)
        return
    if fast.active(): return
    if t=="USER_MESSAGE" and text.strip():
        house.voice.discard(ws)
        await house.chat(text.strip())
        return
    if t!="UI_ACTION": return
    a=m.get("action")
    p=m.get("payload") or {}
    if not isinstance(p,dict): return
    if a=="DND":
        flag=p.get("enabled") is True
        house.clock.do_not_disturb=flag
        db.set_setting("dnd","1" if flag else "0")
        await house.broadcast("elder",dict(type="SETTINGS",dnd=flag))
    elif a=="CONFIRM_REMINDER" and type(p.get("reminder_id")) is int and db.confirm_reminder(p["reminder_id"]):
        house.cancel()
        await house.render(agent.menu("好的，已记下您的确认。接下来想听点什么？"))
        await house.feed("REMINDER",dict(id=p["reminder_id"],title="用药提醒",status="CONFIRMED"))
    elif a in ("LISTENING","PLAYING"):
        bucket=house.voice if a=="LISTENING" else house.playing
        (bucket.add if p.get("enabled") is True else bucket.discard)(ws)
    elif a=="SHOW_REMINDER" and db.pending_reminder():
        house.cancel()
        await house.render(reminder_view(db.pending_reminder()))
    elif a in ("PLAY","MEDIA_NEXT","MENU","CATALOG"):
        house.cancel()
        if a=="MENU": await house.render(agent.menu())
        elif p.get("category") in ("song","story","opera"):
            category=p["category"]
            if a=="CATALOG":await house.render(agent.programs.lookup_card(category))
            elif not p.get("id") or any(x["id"]==p["id"] for x in agent.programs.choices(category)):
                await house.render(agent.media(category,p.get("id",""),after=p.get("after")))

@app.websocket("/ws/{role}")
async def socket(ws:WebSocket,role:str):
    if role not in house.clients or not local_origin(ws.headers.get("origin")):
        await ws.close(code=1008)
        return
    await ws.accept()
    house.clients[role].add(ws)
    house.locks[ws]=asyncio.Lock()
    house.clock.touch()
    try:
        await house.snapshot(role,ws)
        while True:
            s=await ws.receive_text()
            if len(s)>12000: await ws.close(code=1009); break
            try: m=json.loads(s)
            except ValueError: continue
            if isinstance(m,dict): await receive(ws,role,m)
    except (WebSocketDisconnect,RuntimeError,OSError):
        pass
    finally: house.remove(ws)

app.mount("/",StaticFiles(directory=ROOT/"frontend"/"dist",html=True,check_dir=False),name="interface")

