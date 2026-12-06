"""The same five tools power local rehearsal and an OpenAI-compatible chat model."""
import asyncio
import hashlib
import logging
import os
import json
import re
import time
from datetime import datetime
from . import database as db, programs, riddles
from .local_model import local_model
from .config import (ROOT, MODEL_KEY, MODEL, BASE_URL, MODEL_READY, MODEL_TIMEOUT,
                     MODEL_RETRIES, MODEL_MAX_TOKENS, MODEL_TEMPERATURE, MODEL_TOOLS,
                     PROVIDER, CHAT_DAILY_LIMIT, SPEND_CAP, CACHE_TTL)

DATA = ROOT / "backend" / "mock_data"
def read_data(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))

SYSTEM = """你是看山伴老里的北极狐伙伴看山。默认称呼王阿姨。用两三句白话回应，耐心、尊重选择。
适时请老人和家人老友聊聊，不许承诺永久陪伴或替代家人。绝不诊断、给急救或用药指令。
疑似偏方须调用 debunk_rumor，仅转述命中资料。回忆过往时调用 save_life_story，保持原话事实；
偏好、情绪、健康线索或社交线索调用 record_memory，引用真实原话。不要把推测写成事实。
听节目的请求用 play_media，想看看选择用 show_quick_menu。同时有多个意图时分别调用。
老人要求不保存时不要写入，不向孩子透露私密内容。仅陈述工具实际完成的行动。"""
CATEGORIES = ["preference","emotion","health_clue","social"]
FIELDS = {
    "play_media": ("按类别和关键词点播",{"category":["song","story","opera"],"keyword":None}),
    "show_quick_menu": ("展示三个文娱入口",{"prompt_text":None}),
    "debunk_rumor": ("查找可溯源的科普资料",{"query":None}),
    "save_life_story": ("保存这次讲述的故事",{"title":None,"summary":None,"chat_prompt":None}),
    "record_memory": ("记录原话与分类",{"category":CATEGORIES,"content":None,"source_quote":None})}
TOOLS = [{"type":"function","function":{"name":name,"description":desc,"parameters":{
    "type":"object","properties":{k:({"type":"string","enum":v} if v else {"type":"string"}) for k,v in fields.items()},
    "required":list(fields),"additionalProperties":False}}} for name,(desc,fields) in FIELDS.items()]

def frame(mood,text,kind="NONE",title="",**data):
    return dict(type="ELDER_RENDER",pet_mood=mood,speech_text=text,
                ui_card=dict(card_type=kind,title=title,buttons=[],**data))

def menu(text="王阿姨，今天想听点什么？"):
    card=frame("happy",text,"QUICK_MENU","选个喜欢的节目")
    card["ui_card"]["buttons"]=[{"label":label,"action":"PLAY","category":key} for key,label in
        [("song","听老歌"),("story","听评书小说"),("opera","看戏曲电视")]]
    return card

def media(category,keyword="",after=None):
    item=programs.pick(category,keyword,after)
    text="给您放《"+item["title"]+"》。您可以暂停、换一首，或从曲目里挑选。"
    f=frame("music",text,"MEDIA_PLAYER",item["title"],media_url=item["url"],item=item,
            louder=bool(re.search("大点|大一点",keyword)))
    f["ui_card"]["buttons"]=[dict(label=t,action=a) for t,a in [("暂停","MEDIA_PAUSE"),("换一个","MEDIA_NEXT"),("声音大点","VOLUME_UP")]]
    return f

def privacy(text):
    share=not re.search("别告诉|不要告诉|别跟.{0,4}说|不要分享|别分享|保密|不告诉|别让.{0,4}知道|只给我",text)
    save=not re.search("别记|不要记|不记录|别保存|不要保存|不想记|别存",text)
    return bool(save),bool(share)

def first_story(text):
    return re.split(r"[，。！？；,;!?]?\s*(?:群里|另外|还有个问题|听说|顺便|请问|有人说|喝醋|网上说)",text,1)[0].strip(" ，。！？")

def local_calls(text):
    calls=[]
    if re.search("我(?:们)?(?:年轻|小时候|当年|以前)|当年我|那时候我|我.{0,5}(?:棉纺厂|纺织厂)",text) and not re.search("我(?:以前|当年).{0,3}(?:是做什么|做什么工作|喜欢什么)",text):
        excerpt=first_story(text)
        if excerpt:
            title="棉纺厂的旧时光" if "棉纺厂" in excerpt else "记忆里的那段日子"
            calls.append(("save_life_story",dict(title=title,summary=excerpt,chat_prompt="下次通话，可以问问当时一起做这件事的人。")))
    if re.search("偏方|谣言|群里说|软化血管|通血管|疏通血管|红酒护心",text):
        calls.append(("debunk_rumor",dict(query=text)))
    cat=next((c for c,pattern in [("health_clue","睡不着|失眠|腿抽筋|腰酸|没睡好"),("emotion","孤单|想家|难过|开心|寂寞"),("preference","爱听|喜欢|最爱"),("social","老友|老同学|想儿子|想女儿")] if re.search(pattern,text)),None)
    if cat and re.search("我|睡不着|腿抽筋|没睡好|腰酸|失眠",text) and not re.match(r"(你|您|大家|为什么)",text):
        calls.append(("record_memory",dict(category=cat,content={"health_clue":"提到身体感受","emotion":"分享了近况","preference":"提到个人喜好","social":"谈起亲友"}[cat],source_quote=text)))
    music=programs.intent(text)
    if music and music[0]=="play":
        calls.append(("play_media",dict(category=music[1],keyword=text)))
    elif re.search("菜单|有什么节目|有什么好听",text) and not music:
        calls.append(("show_quick_menu",dict(prompt_text="您来挑，我来放。想从哪一项开始？")))
    return calls

def execute(name,args,text):
    fields=FIELDS.get(name,(None,{}))[1]
    if not fields or any(not isinstance(args.get(k),str) or len(args[k])>3000 or (v and args[k] not in v) for k,v in fields.items()):
        return {"error":"参数不符合工具定义"}
    save,share=privacy(text)
    if name=="play_media":
        query=programs.requested_title(text) or args["keyword"]
        if query and not programs.title_match(query) and query not in programs.GENERIC and (programs.requested_title(text) or query.strip() not in text):
            return {"render":programs.lookup_card(args["category"],query)}
        return {"render":media(args["category"],args["keyword"])}
    if name=="show_quick_menu":
        return {"render":menu(args["prompt_text"] if safe_text(args["prompt_text"]) else "您来挑，我来放。今天想听点什么？")}
    if name=="debunk_rumor":
        hit=next((x for x in read_data("zhihu_kb.json") if any(w in args["query"] for w in x["words"]) and any(c in args["query"] for c in x["claims"])),None)
        return {"render":frame("concerned",hit["answer"],"KNOWLEDGE",hit["title"],source=hit["source"],url=hit["url"])} if hit else {"render":frame("concerned","这条说法目前没有查到可靠资料。可以记下问题，下次请医生帮忙分辨。","KNOWLEDGE","这条说法待核实")}
    if not save:
        return {"render":frame("idle","好的，这次聊天内容不记入档案。您想说多少都可以。")}
    if name=="save_life_story":
        row=dict(title=args["title"][:80],summary=args["summary"][:600],chat_prompt=args["chat_prompt"][:150],source_quote=first_story(text) or text,shared=int(share))
        rid=db.insert("INSERT INTO life_stories(title,summary,chat_prompt,source_quote,shared) VALUES(?,?,?,?,?)",tuple(row.values()))
        r={"render":frame("happy","您说的这段往事，已经记下来了。"+("下次和家人通话时，愿意给他们也讲讲吗？" if share else "只留在您的个人档案里。"))}
        if share: r["feed"]=("LIFE_STORY",dict(id=rid,**row))
        return r
    quote=args["source_quote"] if args["source_quote"] and args["source_quote"] in text else text
    rid=db.insert("INSERT INTO memories(category,content,source_quote,shared) VALUES(?,?,?,?)",(args["category"],args["content"][:300],quote,int(share)))
    phrase="我听到了，谢谢您愿意说给我听。" if share else "我听到了，这段话只留在您的个人档案里。"
    result={"render":frame("concerned" if args["category"]=="health_clue" else "happy",phrase+"您想再聊一会儿吗？")}
    if share:
        result["feed"]=("CARE_HINT" if args["category"]=="health_clue" else "MEMORY",dict(id=rid,category=args["category"],title="下次通话，问问最近休息得怎么样。" if args["category"]=="health_clue" else "家人分享了一段近况。"))
    return result

# Tool support is probed once per process so one rejection does not mute the model.
HEALTH={"tools":MODEL_TOOLS,"last_error":None,"last_ok":None,"requests":0}

def model_detail():
    host=re.sub(r"^https?://","",BASE_URL or "api.openai.com").split("/")[0] if MODEL_READY else None
    return {"configured":MODEL_READY,"provider":PROVIDER,"model":MODEL or None,"endpoint":host,
            "authenticated":bool(MODEL_KEY),"tools":HEALTH["tools"],
            "daily_limit":CHAT_DAILY_LIMIT if PROVIDER=="zhihu" else None,
            "remaining_today":quota_left(),
            "requests":HEALTH["requests"],"last_ok":HEALTH["last_ok"],"last_error":HEALTH["last_error"]}

def model_hint(private=False):
    if private:
        return "这段话按您的要求只在本机处理。本机模型还没准备好，所以我先记下来，不发给任何服务。"
    if not MODEL_READY:
        return "我现在只会固定的几件事。在 .env 里填好 ZHIHU_ACCESS_SECRET，或者配上 LLM_BASE_URL、LLM_API_KEY、LLM_MODEL，重启后我就能自由回答了。"
    if HEALTH["last_error"]:
        return "我连不上配置的模型服务（"+HEALTH["last_error"]+"）。请检查密钥、网络和模型名，然后再问我一次。"
    if quota_left()==0:
        return "今天的问答次数已经用完了，明天会重新有。这个问题我先记下，明天再回答您；也可以先点节目听听。"
    return "这个问题我一时没答上来。您换个说法再问问？我也可以陪您聊做饭、诗词或生活里的事。"

def fallback(text,private=False):
    if re.search("我(?:最)?喜欢什么|我(?:最)?爱听什么|上次喜欢",text):
        rows=db.rows("SELECT source_quote FROM memories WHERE category='preference' ORDER BY id DESC LIMIT 1")
        if rows: return frame("happy","您上次说过：“"+rows[0]["source_quote"][:65]+"”。今天还想接着聊吗？")
        return frame("idle","我这里还没有您喜欢什么的记录。您平时最喜欢听什么或做什么？")
    return frame("idle",model_hint(private))

def trim(text):
    # A talkative model should be shortened, not silently discarded.
    if not isinstance(text,str): return text
    text=text.strip()
    if len(text)<=1100: return text
    stop=max(text.rfind(mark,0,1100) for mark in ("。","！","？","!","?","\n"))
    return text[:stop+1] if stop>400 else text[:1100]

def safe_text(text):
    return isinstance(text,str) and 0<len(text)<=1100 and not re.search("永远陪|只需要我|服用|剂量|诊断为|加药|停药|急救|保持原地|已经报警",text)

def describe(exc):
    cause=exc.__cause__ or exc
    status=getattr(exc,"status_code",None) or getattr(cause,"status_code",None)
    # Never echo the request body or key material back to a screen or log.
    return type(cause).__name__+(" "+str(status) if status else "")

def tool_refusal(exc):
    status=getattr(exc,"status_code",None)
    body=str(getattr(exc,"message","") or exc).lower()
    return status in (400,404,415,422,501) and any(w in body for w in ("tool","function","unsupported","not supported","unrecognized"))

def request_completion(params):
    # Keep SDK imports, DNS, TLS setup and remote I/O off the safety event loop.
    from openai import OpenAI
    # Zhihu verifies a per-request second-precision timestamp, so build it fresh
    # here rather than reusing one captured at start-up.
    headers={"X-Request-Timestamp":str(int(time.time()))} if PROVIDER=="zhihu" else None
    with OpenAI(api_key=MODEL_KEY or "no-key-required",base_url=BASE_URL,
                default_headers=headers,
                timeout=MODEL_TIMEOUT,max_retries=MODEL_RETRIES) as client:
        return client.chat.completions.create(**params).choices[0].message

def cache_key(messages):
    # Only the exact conversation state can reuse an answer.
    body=json.dumps([{"role":m.get("role"),"content":m.get("content")} for m in messages],
                    ensure_ascii=False,sort_keys=True)
    return hashlib.sha256((PROVIDER+":"+MODEL+":"+body).encode("utf-8")).hexdigest()

def cache_get(key):
    if CACHE_TTL<=0:return None
    rows=db.rows("SELECT reply,created_at FROM llm_cache WHERE key=? AND created_at > datetime('now',?)",
                 (key,"-"+str(CACHE_TTL)+" seconds"))
    return rows[0]["reply"] if rows else None

def cache_put(key,reply):
    db.insert("INSERT OR REPLACE INTO llm_cache(key,reply,model) VALUES(?,?,?)",(key,reply,MODEL))

def spent_today():
    today=datetime.now().strftime("%Y-%m-%d")
    rows=db.rows("SELECT used FROM api_budget WHERE day=? AND name='chat'",(today,))
    return rows[0]["used"] if rows else 0

def spend():
    today=datetime.now().strftime("%Y-%m-%d")
    db.insert("INSERT INTO api_budget(day,name,used) VALUES(?, 'chat', 1) "
              "ON CONFLICT(day,name) DO UPDATE SET used=used+1",(today,))
    return spent_today()

def quota_left():
    # Whichever ceiling is tighter wins, so one secret cannot overspend.
    limits=[x for x in (CHAT_DAILY_LIMIT if PROVIDER=="zhihu" else None,SPEND_CAP or None) if x]
    if not limits:return None
    return max(min(limits)-spent_today(),0)

class BudgetExhausted(RuntimeError):
    pass

async def completion(params):
    # Every path goes through here, so the ceiling cannot be bypassed.
    if SPEND_CAP and spent_today()>=SPEND_CAP:
        raise BudgetExhausted("今日调用已达上限")
    HEALTH["requests"]+=1
    try:
        message=await asyncio.to_thread(request_completion,params)
    except Exception as exc:
        if params.get("tools") is None or not tool_refusal(exc):
            HEALTH["last_error"]=describe(exc)
            raise
        # The endpoint speaks plain chat only. Drop the schemas and keep the conversation.
        HEALTH["tools"]=False
        params.pop("tools",None)
        logging.getLogger(__name__).warning("Endpoint rejected tool definitions; continuing as plain chat")
        try:
            message=await asyncio.to_thread(request_completion,params)
        except Exception as retry:
            HEALTH["last_error"]=describe(retry)
            raise
    spend()
    # A thinking model can burn the whole budget on reasoning and return no
    # answer. Retry once with room to think and still speak.
    if not (getattr(message,"content","") or "").strip() and params.get("max_tokens"):
        budget=min(max(params["max_tokens"]*3,MODEL_MAX_TOKENS),8192)
        if budget>params["max_tokens"]:
            params=dict(params,max_tokens=budget)
            logging.getLogger(__name__).warning("Empty answer with reasoning only; retrying with %s tokens",budget)
            message=await asyncio.to_thread(request_completion,params)
            spend()
    HEALTH["last_error"]=None
    HEALTH["last_ok"]=datetime.now().isoformat(timespec="seconds")
    return message

async def answer_messages(messages):
    """Return (text, source) where source is cache, model, quota or None."""
    key=cache_key(messages)
    cached=cache_get(key)
    if cached:
        return cached,"cache"
    if quota_left()==0:
        return None,"quota"
    params=dict(model=MODEL,messages=messages)
    if PROVIDER!="zhihu":
        params.update(max_tokens=MODEL_MAX_TOKENS,temperature=MODEL_TEMPERATURE)
    try:
        message=await completion(params)
    except BudgetExhausted:
        return None,"quota"
    reply=trim((getattr(message,"content","") or "").strip())
    if not reply:return None,None
    cache_put(key,reply)
    return reply,"model"

async def selftest():
    params=dict(model=MODEL,messages=[{"role":"user","content":"请用一句话问候王阿姨。"}])
    if PROVIDER!="zhihu":
        # Zhida rejects extra fields; every other endpoint needs room to think and answer.
        params.update(max_tokens=MODEL_MAX_TOKENS,temperature=MODEL_TEMPERATURE)
    try:
        message=await completion(params)
    except Exception as exc:
        return False,"调用失败："+describe(exc)
    reply=(message.content or "").strip()
    return (True,reply) if reply else (False,"服务返回了空回复。请确认 LLM_MODEL 名称正确。")

CHAT_PROMPT = """你叫看山，用亲切的中文和长辈直接交谈。先回答对方真正问的问题，再按需要给一个例子。承接上文的追问，不反复自我介绍、复述问题或催人听节目。通常用二至四句话，问做法时，直接给可操作的三步及必要的量，不另推荐与问题无关的做法。讲故事、猜谜、接诗句时直接开始，而且记住本轮题目。给谜语时先不要揭晓答案。你不掌握实时新闻、天气或市场价格，不编造查询结果、家人的状态、记忆保存和播放操作。不确定就直说。健康问题不诊断，不建议调整药量。"""
def model_messages(text,history,cloud=False):
    messages = [{"role":"system","content":CHAT_PROMPT if not cloud else SYSTEM+"\n"+CHAT_PROMPT}]
    # Keep verified explanations in context when someone asks for a simpler rephrasing.
    topic = text
    if history and re.search("换个.{0,8}说法|简单.{0,3}说|讲给.{0,4}听|再解释|举个例子",text):
        topic += " " + history[-1]["question"]
    for item in read_data("science_notes.json"):
        if re.search(item["topic"],topic):
            messages[0]["content"] += "\n当前话题参考资料（"+item["source"]+"）："+item["fact"]
    for turn in history[-6:]:
        if cloud and not turn["shared"]:continue
        messages.extend([{"role":"user","content":turn["question"][:400]},{"role":"assistant","content":turn["answer"][:450]}])
    messages.append({"role":"user","content":text[:1600]})
    return messages

async def converse(text, feed, valid, history=(), current_card=None):
    # Slow requests are cancellable. Side effects occur only after the epoch check.
    results={}
    async def apply(name,args):
        if not valid(): raise asyncio.CancelledError
        if name not in results:
            r=execute(name,args,text)
            if r.get("feed"): await feed(*r["feed"])
            if not r.get("error"): results[name]=r
            return r
        return results[name]
    if re.search("我(?:最)?喜欢什么|我(?:最)?爱听什么|上次喜欢",text):
        return fallback(text)
    if re.search("今天.{0,3}(几号|星期几|周几|日期)|现在.{0,2}几点",text):
        now=datetime.now()
        return frame("happy",f"现在是{now.year}年{now.month}月{now.day}日，星期{'一二三四五六日'[now.weekday()]}，{now.hour}点{now.minute:02d}分。")
    if re.search(r"(今天|明天|现在|最近).{0,9}(天气|气温|下雨|股价|新闻)|天气预报",text):
        return frame("idle","我这里没有实时数据，暂时查不到。您可以告诉我看到的预报或消息，我陪您一起看。")
    game=riddles.interaction(text,current_card,frame)
    if game:return game
    if re.fullmatch(r"(看山[，, ]*)?(你(都)?(能|会)(做|干|帮我做)?(些)?什么|你有什么功能)[呀啊吗？?。]*",text):
        return menu("我可以陪您聊生活、讲故事、猜谜，也能按曲名放音乐。您想先试哪一样？")
    music=programs.intent(text)
    if music and music[0]=="catalog":return programs.lookup_card(music[1])
    if music and music[0]=="lookup":return programs.lookup_card(music[1],music[2])
    if music and music[0]=="control":
        c=current_card or {}
        item=c.get("item")
        if not item:return programs.lookup_card()
        if re.search("下一|换",music[1]):return media(item["category"],after=item["id"])
        action="pause" if re.search("暂停|先停|停止",music[1]) else "louder" if "大" in music[1] else "quieter" if "小" in music[1] else "resume"
        view=media(item["category"],item["id"])
        view["ui_card"]["command"]=action
        view["speech_text"]={"pause":"已请求暂停。","resume":"继续为您播放。","louder":"给您把音量调大一点。","quieter":"给您把音量调小一点。"}[action]
        return view
    planned=local_calls(text)
    model_reply=None
    model_state=None
    private=privacy(text)!=(True,True)
    # Unshared turns are filtered out of the payload, so one private turn no longer mutes the model.
    if MODEL_READY and not private:
        try:
            prefs=db.rows("SELECT source_quote FROM memories WHERE category='preference' AND shared=1 ORDER BY id DESC LIMIT 3")
            context=json.dumps([r["source_quote"][:120] for r in prefs],ensure_ascii=False)
            messages=model_messages(text,history,cloud=True)
            if prefs:messages.insert(1,dict(role="user",content="供参考的既有偏好记录："+context))
            if HEALTH["tools"]:
                # Generic endpoints keep the full tool loop; the cache stores its final text.
                params=dict(model=MODEL,messages=messages,tools=TOOLS)
                for _ in range(3):
                    msg=await completion(params)
                    if not getattr(msg,"tool_calls",None):
                        model_reply=trim(msg.content)
                        break
                    tool_calls=getattr(msg,"tool_calls",None) or []
                    messages.append(msg.model_dump(exclude_none=True,include={"role","content","tool_calls"}))
                    for call in tool_calls[:8]:
                        try:
                            args=json.loads(call.function.arguments)
                        except (ValueError,AttributeError):
                            args={}
                        r=await apply(call.function.name,args if isinstance(args,dict) else {})
                        result=r.get("render",{}).get("speech_text",r.get("error",""))
                        messages.append(dict(role="tool",tool_call_id=call.id,content=result or ""))
                if model_reply:cache_put(cache_key(messages),model_reply)
            else:
                # Plain-chat endpoints (Zhihu Zhida) answer from cache and spend quota last.
                model_reply,model_state=await answer_messages(messages)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            if os.getenv("KANSHAN_DEBUG_MODEL")=="1":
                logging.getLogger(__name__).exception("Cloud model diagnostic")
            logging.getLogger(__name__).warning("Cloud model unavailable; offline tools used (%s)",describe(exc))
    for name,args in planned:
        await apply(name,args)
    for name in ("debunk_rumor","play_media","show_quick_menu"):
        if name in results:
            render=results[name]["render"]
            if name=="debunk_rumor" and "save_life_story" in results and privacy(text)[0]:
                render["speech_text"]+=" 您刚讲的往事也记下了。"
            return render
    if re.search("诊断|用药|吃什么药|药量|剂量|疼|不舒服|要吃药",text):
        return frame("concerned","身体上的问题，可以请医生帮您看看。要不要把想问的事写下来？")
    if "save_life_story" in results and (privacy(text)!=(True,True) or not re.search("为什么|怎么|什么|如何|为何|吗[？?]?$|[？?]",text)):
        return results["save_life_story"]["render"]
    if "record_memory" in results and privacy(text)!=(True,True):
        return results["record_memory"]["render"]
    if not safe_text(model_reply):
        if local_model.state()!="unavailable":
            try:
                model_reply=trim(await local_model.answer(model_messages(text,history)))
            except (RuntimeError,OSError,ValueError,TimeoutError) as exc:
                logging.getLogger(__name__).warning("Local conversation unavailable: %s",type(exc).__name__)
            except Exception as exc:
                logging.getLogger(__name__).warning("Local inference did not finish: %s",type(exc).__name__)
    if safe_text(model_reply):
        return frame("happy",model_reply.strip())
    if "record_memory" in results:return results["record_memory"]["render"]
    return fallback(text,private)

