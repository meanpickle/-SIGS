from . import database as db
from .config import RISK_WORDS

def check_fast_track(text):
    return any(word in text for word in RISK_WORDS)

def active():
    return next(iter(db.rows("SELECT * FROM sos_events WHERE status!='RESOLVED' LIMIT 1")),None)

def trigger(source,text):
    with db.connection() as con:
        con.execute("INSERT OR IGNORE INTO sos_events(trigger_source,trigger_text) VALUES(?,?)",(source,text))
    return active()

def transition(event_id,old,new,handler=None):
    with db.connection() as con:
        changed=con.execute("""UPDATE sos_events SET status=?,handler_name=coalesce(?,handler_name),updated_at=CURRENT_TIMESTAMP
            WHERE id=? AND status=?""",(new,handler,event_id,old)).rowcount
        if changed:
            return dict(con.execute("SELECT * FROM sos_events WHERE id=?",(event_id,)).fetchone())

def packet(event):
    return dict(type="SOS_ALERT",event_id=event["id"],**event)

def render(event):
    phrase={"SENT":"求助已发出，正在等待家人端上线。",
            "DELIVERED":"家人端已收到求助，正在等待家人接手。",
            "ACKNOWLEDGED":(event["handler_name"] or "家人")+"已接手，会尽快联系您。",
            "RESOLVED":"家人已将这次求助标为处理完毕。"}[event["status"]]
    return {"type":"ELDER_RENDER","pet_mood":"alert" if event["status"] in ("SENT","DELIVERED") else "happy",
            "speech_text":phrase,"ui_card":{"card_type":"SOS_ALERT","title":"家人求助","buttons":[],"event":event}}

