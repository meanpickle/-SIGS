"""Conversation and recording regressions over the public WebSocket entry point."""
import asyncio
import tempfile
import sys
from pathlib import Path
from acceptance import api,receive,role,send,server

async def exercise(base):
    async with role(base,"elder") as ws:
        await receive(ws,"ELDER_RENDER")
        async def ask(question):
            await send(ws,"USER_MESSAGE",text=question)
            return await receive(ws,"ELDER_RENDER",timeout=90)
        answers=[]
        answer_key=None
        for q in ("彩虹是怎么形成的？","换个小朋友也听得懂的说法。","我只剩两个鸡蛋，怎么蒸蛋羹？","给我出一个谜语，先别说答案。","我猜不出来，公布刚才那道谜的答案。"):
            r=await ask(q)
            answers.append(r["speech_text"])
            if r["ui_card"]["card_type"]=="RIDDLE":
                sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
                from backend.riddles import RIDDLES
                answer_key=RIDDLES[r["ui_card"]["riddle"]][2]
            if "公布刚才" in q:assert answer_key and answer_key in answers[-1]
            print(q,r["speech_text"],flush=True)
            assert "暂时没能生成回答" not in answers[-1] and "这次没有处理好" not in answers[-1]
        assert len(set(answers))==5
        assert any(x in answers[0] for x in ("雨","光","阳","水"))
        assert any(x in answers[1] for x in ("彩虹","太阳","阳光","雨","水滴","光线"))
        assert any(x in answers[2] for x in ("蒸","蛋液","鸡蛋"))
        cat=(await ask("曲库里有哪些歌？"))["ui_card"]
        assert cat["card_type"]=="CATALOG" and len(cat["items"])>=8
        for item in cat["items"]:
            assert item.get("source") and item["url"].startswith("/media/")
        song=(await ask("请播放阳关三叠"))["ui_card"]
        assert song["item"]["title"]=="阳关三叠"
        assert (await ask("暂停"))["ui_card"]["command"]=="pause"
        assert (await ask("下一首"))["ui_card"]["item"]["id"]!=song["item"]["id"]
        missing=(await ask("播放月亮代表我的心"))["ui_card"]
        assert missing["card_type"]=="CATALOG" and missing["query"]=="月亮代表我的心"
        api(base,"/api/demo/trigger_reminder",{})
        await receive(ws,"ELDER_RENDER")
        resume=await ask("今天星期几？")
        assert "星期" in resume["speech_text"] and resume["pending_reminder"]
        await send(ws,"UI_ACTION",action="SHOW_REMINDER")
        reminder=(await receive(ws,"ELDER_RENDER"))["ui_card"]
        await send(ws,"UI_ACTION",action="CONFIRM_REMINDER",payload={"reminder_id":reminder["reminder_id"]})
        await receive(ws,"ELDER_RENDER")
        await send(ws,"USER_MESSAGE",text="详细讲讲月亮的由来")
        await send(ws,"USER_MESSAGE",text="我跌倒了")
        urgent=await receive(ws,"ELDER_RENDER",lambda r:r["ui_card"]["card_type"]=="SOS_ALERT",timeout=2)
        assert urgent["ui_card"]["event"]["status"]=="SENT"
        print("PASS multi-turn generation, eight real recordings, unavailable title, spoken controls, chat during reminder and SOS preemption",flush=True)

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp,server(tmp) as base: asyncio.run(exercise(base))
