"""Local recordings, title lookup and explicit external search for missing songs."""
import json
import re
from functools import lru_cache
from urllib.parse import urlencode
from .config import ROOT
from .music_library import user_tracks

LABELS = {"song":"音乐","story":"评书","opera":"戏曲"}
GENERIC = {"音乐","歌","歌曲","老歌","一首歌","首歌","一首老歌","首老歌","首音乐","评书","评书小说","小说","段评书","个评书","戏","看戏","戏曲","戏曲电视","京剧","越剧","听歌","故事","歌听听","一段音乐","首曲子","古琴","点音乐"}

@lru_cache(maxsize=1)
def recordings():
    return json.loads((ROOT/"backend/mock_data/media_catalog.json").read_text(encoding="utf-8"))

def catalog():
    return recordings()+user_tracks()

def choices(category):
    return [x for x in catalog() if x["category"] == category]

def title_match(text):
    return next((x for x in catalog() if x["title"] in text),None)

def lookup_card(category="song", query=""):
    text="这里有"+str(len(choices(category)))+"段"+LABELS[category]+"，点名字就能播放。"
    if query:
        text="本机还没有《"+query+"》。您可以去音乐平台找这首，也可以选下面收录的节目。"
    return dict(type="ELDER_RENDER",pet_mood="happy",speech_text=text,ui_card={
        "card_type":"CATALOG","title":LABELS[category]+"曲目","category":category,
        "query":query,"items":choices(category),"buttons":[],
        "search_url":"https://y.qq.com/n/ryqq/search?"+urlencode({"w":query}) if query else ""})

def pick(category,keyword="",after=None):
    entries=choices(category)
    if after:
        for idx,item in enumerate(entries):
            if item["id"] == after: return entries[(idx+1)%len(entries)]
    return next((x for x in entries if x["id"]==keyword or x["title"] in keyword),entries[0])

def requested_title(text):
    quoted=re.search(r"[《「“]([^》」”]{1,64})[》」”]",text)
    if quoted:return quoted.group(1)
    match=re.search(r"(?:帮我播放|播放|放一首|放首|来一首|来首|我想听|我要听|我想点|点一首|想听|请放|帮我放|放个|放一下|我想看|^放)(.+)",text)
    if not match:return ""
    q=re.split(r"[，。！？,!?]|声音大|声音小",match.group(1),1)[0].strip()
    q=re.sub(r"^(?:一段|一首|一曲|一支|一些|一场|一点|点|听听|一下|段|个)", "", q).strip()
    q=re.sub(r"(吧|好吗|可以吗|谢谢|听听)$","",q).strip()
    if any(w in q for w in ("你说","你讲","讲故事","你聊","笑话","个故事","你的看法","怎么","为什么")):
        return ""
    return "" if not q or q in GENERIC else q[:70]

def intent(text):
    if re.search("有哪些歌|哪些歌|有什么歌|什么歌可以|有什么曲|能听什么|曲库|歌单|选曲|选歌|节目单|列出.*歌",text):return ("catalog","song","")
    control = text.strip(" ，。！？,.!?")
    if re.fullmatch(r"(请|帮我|给我)?(暂停|先停一下|停止播放|继续播放|恢复播放|下一首|换一首|换个节目|下一段|换一个|大声一点|声音大点|音量大一点|小声一点|声音小点|音量小一点)(吧|音乐|这首歌)?",control):return ("control",control,"")
    artist=re.search(r"^(.{1,24})的歌(?:有吗|有哪些|能听吗)[？?。]?$",text)
    if artist:return ("lookup","song",artist.group(1))
    hit=title_match(text)
    asking=re.search("为什么|怎么|如何|是什么|区别|介绍|谁(写|创作|演奏)|讲讲|由来|意思|作者|背景|讲的什么|好听吗|听过吗",text)
    if hit and not asking and not re.search("不想听|别放|不要放|不喜欢|不要听",text): return ("play",hit["category"],hit["id"])
    if asking or re.search("不想听|别放|不要放|不喜欢|不要听",text):return None
    if not re.search("^放|唱首歌|播放|来首|来一首|来段|放首|放一|放段|放个|放歌|点播|点一首|听|看戏|看京剧|看越剧|看个戏",text):
        return None
    category=next((c for c,words in [("story","评书|小说|单田芳|听故事"),("opera","戏曲|看戏|京剧|越剧"),("song","音乐|歌|曲|古琴")] if re.search(words,text)),None)
    named=requested_title(text)
    if named and not hit:return ("lookup",category or "song",named)
    return ("play",category,"") if category else None
