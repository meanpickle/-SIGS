"""Use a fresh temporary database, loopback port, and local OpenAI-compatible fixture."""
import asyncio
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.error import HTTPError
from websockets.asyncio.client import connect

ROOT=Path(__file__).resolve().parents[1]
def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        return s.getsockname()[1]

def api(base,path,body=None):
    req=Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers={"Content-Type":"application/json"})
    with urlopen(req,timeout=5) as res: return res.read().decode()

@contextmanager
def server(folder,other=None):
    p=port()
    env={**os.environ,"KANSHAN_ROOT":str(ROOT),"KANSHAN_DB":str(Path(folder)/"qa.db"),"KANSHAN_PORT":str(p),"LLM_API_KEY":"","LLM_MODEL":"","LLM_BASE_URL":"","ZHIHU_ACCESS_SECRET":"","IDLE_SECONDS":"900",**(other or {})}
    cmd=[os.environ["KANSHAN_TEST_BIN"]] if "KANSHAN_TEST_BIN" in os.environ else [sys.executable,str(ROOT/"run.py")]
    log=tempfile.TemporaryFile(mode="w+b")
    proc=subprocess.Popen(cmd+["--no-browser"],env=env,stdout=log,stderr=log)
    base="http://127.0.0.1:"+str(p)
    try:
        for _ in range(200):
            if proc.poll() is not None: raise RuntimeError("Server exited "+str(proc.returncode))
            try:
                if "kanshan-banlao" in api(base,"/api/status"): break
            except OSError: time.sleep(.10)
        else: raise TimeoutError("server startup")
        yield base
    except BaseException:
        log.seek(0)
        print(log.read().decode("utf-8","replace")[-2800:],file=sys.stderr)
        raise
    finally:
        proc.terminate()
        try:proc.wait(6)
        except subprocess.TimeoutExpired: proc.kill();proc.wait()
        log.close()

async def receive(ws,typ,pred=lambda p:True,timeout=4):
    async with asyncio.timeout(timeout):
        while True:
            p=json.loads(await ws.recv())
            if p["type"]==typ and pred(p):return p
async def send(ws,kind,**kwargs):
    await ws.send(json.dumps(dict(type=kind,**kwargs),ensure_ascii=False))
async def chat(ws,text):
    await send(ws,"USER_MESSAGE",text=text)
    return await receive(ws,"ELDER_RENDER",timeout=90)
def role(base,name):return connect(base.replace("http:","ws:")+"/ws/"+name,proxy=None)

async def offline(base):
    async with role(base,"elder") as e,role(base,"child") as c:
        await receive(e,"ELDER_RENDER");await receive(c,"SNAPSHOT")
        api(base,"/api/demo/trigger_proactive",{})
        assert (await receive(e,"ELDER_RENDER"))["tea"]
        for category in ("song","story","opera"):
            await send(e,"UI_ACTION",action="PLAY",payload={"category":category})
            card=(await receive(e,"ELDER_RENDER"))["ui_card"]
            assert card["item"]["category"]==category
            with urlopen(base+card["media_url"]) as f: assert f.read(32)[4:8]==b"ftyp"
            await send(e,"UI_ACTION",action="MEDIA_NEXT",payload={"category":category,"after":card["item"]["id"]})
            assert (await receive(e,"ELDER_RENDER"))["ui_card"]["item"]["id"]!=card["item"]["id"]
        print("PASS proactive menu, three media categories and next-track controls")
        t="我年轻时在棉纺厂做过挡车工，群里说喝醋能软化血管是真的吗？"
        assert (await chat(e,t))["ui_card"]["card_type"]=="KNOWLEDGE"
        story=(await receive(c,"CHILD_FEED_UPDATE",lambda p:p["feed_type"]=="LIFE_STORY"))["data"]
        assert "棉纺厂" in story["summary"] and "醋" not in story["source_quote"]
        await chat(e,"我喜欢听评书")
        assert "评书" in (await chat(e,"您还记得我喜欢什么吗"))["speech_text"]
        await chat(e,"昨晚腿抽筋，别告诉孩子")
        await chat(e,"我小时候爱吃糖，不要保存")
        await chat(e,"这几天睡不着")
        hint=(await receive(c,"CHILD_FEED_UPDATE",lambda p:p["feed_type"]=="CARE_HINT"))
        assert "睡不着" not in str(hint)
        family=api(base,"/api/export/memories?format=json&scope=family")
        elder=api(base,"/api/export/memories?format=md")
        assert "棉纺厂" in family and "腿抽筋" not in family and "睡不着" not in family
        assert "腿抽筋" in elder and "爱吃糖" not in elder
        assert (await chat(e,"网上这个偏方是真的吗"))["ui_card"]["title"]=="这条说法待核实"
        print("PASS multi-intent; quote, source, privacy, preference recall; JSON and Markdown")
        row=json.loads(api(base,"/api/demo/trigger_reminder",{}))
        await receive(e,"ELDER_RENDER",lambda p:p["ui_card"]["card_type"]=="REMINDER")
        await send(e,"UI_ACTION",action="CONFIRM_REMINDER",payload={"reminder_id":row["id"]})
        await receive(c,"CHILD_FEED_UPDATE",lambda p:p["data"].get("status")=="CONFIRMED")
        await receive(e,"ELDER_RENDER")
        await send(e,"UI_ACTION",action="DND",payload={"enabled":True})
        await receive(e,"SETTINGS",lambda p:p["dnd"])
        for endpoint in ("trigger_proactive","trigger_reminder"):
            try:api(base,"/api/demo/"+endpoint,{})
            except HTTPError as err: assert err.code==409
            else: raise AssertionError("DND guard")
        await send(e,"UI_ACTION",action="DND",payload={"enabled":False})
        await receive(e,"SETTINGS")
        print("PASS medication confirmation and do-not-disturb")
        await c.close()
        start=time.monotonic()
        await send(e,"USER_MESSAGE",text="我跌倒了")
        event=(await receive(e,"ELDER_RENDER"))["ui_card"]["event"]
        assert event["status"]=="SENT" and event["trigger_source"]=="KEYWORD"
        print("PASS disconnected family stays SENT; local fast-path %.1f ms"%((time.monotonic()-start)*1000))
        async with role(base,"child") as c2:
            sos=await receive(c2,"SOS_ALERT")
            eid=sos["event_id"]
            await send(c2,"SOS_ACK",event_id=eid,handler_name="小张") # premature ACK ignored
            for req,st in [("SOS_RECEIPT","DELIVERED"),("SOS_ACK","ACKNOWLEDGED"),("SOS_RESOLVE","RESOLVED")]:
                await send(c2,req,event_id=eid,handler_name="小张")
                assert (await receive(c2,"SOS_ALERT"))["status"]==st
                assert (await receive(e,"ELDER_RENDER"))["ui_card"]["event"]["status"]==st
        print("PASS reconnect, real receipt, human handoff, resolution")
        await send(e,"SOS_TRIGGER")
        assert (await receive(e,"ELDER_RENDER"))["ui_card"]["event"]["trigger_source"]=="BUTTON"

async def restart(base):
    async with role(base,"elder") as e:
        assert (await receive(e,"ELDER_RENDER"))["ui_card"]["event"]["status"]=="SENT"
        assert "棉纺厂" in api(base,"/api/export/memories")
        api(base,"/api/demo/reset",{"confirm":"RESET"})
        assert not json.loads(api(base,"/api/export/memories?format=json"))["life_stories"]
        await receive(e,"ELDER_RENDER",lambda p:p["ui_card"]["card_type"]=="QUICK_MENU")
        await receive(e,"ELDER_RENDER",lambda p:p.get("tea"),timeout=13)
        print("PASS SQLite restart, confirmed reset, automatic idle greeting")

class FakeLLM(BaseHTTPRequestHandler):
    logs=[]
    started=threading.Event()
    def log_message(self,*args): pass
    def do_POST(self):
        q=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.logs.append(q)
        if any("慢响应测试" in str(m.get("content")) for m in q["messages"]):
            self.started.set(); time.sleep(2)
        if q["messages"][-1]["role"]=="tool":
            m=dict(role="assistant",content="这几项都整理好了。您想从哪里开始？")
        else:
            tools=[("play_media",{"category":"song","keyword":""}),("show_quick_menu",{"prompt_text":"想听点什么？"}),
                   ("record_memory",{"category":"preference","content":"爱听小曲","source_quote":"我爱听小曲"}),
                   ("save_life_story",{"title":"当年的乐队","summary":"我爱听小曲","chat_prompt":"聊聊小曲。"}),("debunk_rumor",{"query":"喝醋"})]
            calls=[dict(type="function",id="call"+str(i),function=dict(name=n,arguments=json.dumps(a))) for i,(n,a) in enumerate(tools)]
            m=dict(role="assistant",content=None,tool_calls=calls)
        response=dict(id="local-fixture",object="chat.completion",created=int(time.time()),model="fixture",choices=[dict(index=0,message=m,finish_reason="tool_calls" if "tool_calls" in m else "stop")])
        data=json.dumps(response).encode()
        self.send_response(200);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(data)));self.end_headers()
        try: self.wfile.write(data)
        except OSError: pass

async def model_test(base):
    async with role(base,"elder") as e:
        await receive(e,"ELDER_RENDER")
        await send(e,"USER_MESSAGE",text="我爱听小曲")
        f=await receive(e,"ELDER_RENDER",timeout=45)
        assert f["ui_card"]["card_type"]=="KNOWLEDGE"
        assert len(FakeLLM.logs)==2 and sum(m["role"]=="tool" for m in FakeLLM.logs[1]["messages"])==5
        assert len(FakeLLM.logs[0]["tools"])==5
        n=len(json.loads(api(base,"/api/export/memories?format=json"))["life_stories"])
        await send(e,"USER_MESSAGE",text="慢响应测试")
        assert await asyncio.to_thread(FakeLLM.started.wait,3)
        await send(e,"USER_MESSAGE",text="煤气味")
        assert (await receive(e,"ELDER_RENDER",timeout=1))["ui_card"]["event"]["status"]=="SENT"
        await asyncio.sleep(2.2)
        assert n==len(json.loads(api(base,"/api/export/memories?format=json"))["life_stories"])
        assert len(FakeLLM.logs)==3
        print("PASS OpenAI SDK fixture: five tool calls and results; SOS interrupts delayed model")

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp:
        with server(tmp) as base: asyncio.run(offline(base))
        with server(tmp,{"IDLE_SECONDS":"5"}) as base: asyncio.run(restart(base))
    mock=ThreadingHTTPServer(("127.0.0.1",0),FakeLLM)
    threading.Thread(target=mock.serve_forever,daemon=True).start()
    try:
        with tempfile.TemporaryDirectory() as tmp, server(tmp,{"LLM_API_KEY":"local-fixture","LLM_MODEL":"fixture","LLM_BASE_URL":"http://127.0.0.1:"+str(mock.server_port)+"/v1"}) as base:
            asyncio.run(model_test(base))
    finally: mock.shutdown()

