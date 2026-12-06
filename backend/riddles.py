"""A short, turn-based guessing game with consistent clues and answers."""
import re
import secrets

RIDDLES = [
    ("有个小伙伴，你走它也走，灯一关它就不见了。猜猜它是谁？","白天太阳照着您时，往地上看看。","影子",("影子","人影","影儿")),
    ("什么东西身上有很多孔，却还能吸住水？","洗碗、擦桌子时有时会用到它。","海绵",("海绵",)),
    ("身穿好几层衣裳，剥开它，眼睛容易流泪。猜一种蔬菜。","切它的时候，厨房里常常会有一股辛辣味。","洋葱",("洋葱","圆葱","葱头")),
    ("白天睡觉夜里忙，手里提着一盏小灯笼。猜一种昆虫。","夏夜的草丛里，有时能看见它一闪一闪。","萤火虫",("萤火虫","萤火","火萤")),
    ("一把小伞长在地上，雨过后，常在林子里冒头。猜一种东西。","它的伞盖下面有一根短短的柄。","蘑菇",("蘑菇","菌菇","菌子")),
    ("它有很多齿，却一口饭也不吃，每天专管头发的事。","清晨对着镜子，您可能会用到它。","梳子",("梳子","发梳","木梳"))]

def interaction(text, card, frame):
    current=(card or {}).get("riddle") if (card or {}).get("card_type")=="RIDDLE" else None
    if re.search(r"猜.{0,3}谜|出.{0,6}谜|来.{0,4}谜语", text) or (current is not None and re.search("换一[道个题]|下一题|再来一[个道]",text)):
        candidates=[i for i in range(len(RIDDLES)) if i!=current]
        current=secrets.choice(candidates)
        line=RIDDLES[current][0]
    elif current is None:return None
    else:
        question,hint,answer,aliases=RIDDLES[current]
        if re.search("答案|揭晓|公布|猜不出|猜不到",text):
            return frame("happy","谜底是"+answer+"。"+hint,"RIDDLE_END","谜底揭晓")
        if re.search("提示|线索",text):line=hint
        elif any(alias in text for alias in aliases):
            return frame("happy","猜中了，就是"+answer+"！","RIDDLE_END","猜对了")
        elif re.match(r"^(?:我猜|是不是|会不会是|是.{1,8}[吗吧？?])",text) or (len(text.strip("。？?"))<=4 and not re.search("歌|乐|戏|评书|节目|暂停|播放|你好|再见|谢谢|日期|今天|天气|现在",text)):
            line="还差一点。"+hint
        else:return None
    return frame("happy",line,"RIDDLE","猜谜时间",riddle=current)
