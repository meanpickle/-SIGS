import sqlite3
from contextlib import contextmanager
from .config import DB_PATH

@contextmanager
def connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=5)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()

def init():
    with connection() as db:
        db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS local_tracks(id TEXT PRIMARY KEY,title TEXT NOT NULL,ext TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY,category TEXT NOT NULL,content TEXT NOT NULL,source_quote TEXT,shared INTEGER DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS life_stories(id INTEGER PRIMARY KEY,title TEXT NOT NULL,summary TEXT NOT NULL,chat_prompt TEXT,source_quote TEXT,shared INTEGER DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY,title TEXT NOT NULL,remind_time TEXT,status TEXT DEFAULT 'PENDING',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS sos_events(id INTEGER PRIMARY KEY,trigger_source TEXT NOT NULL,trigger_text TEXT,status TEXT DEFAULT 'SENT',handler_name TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
        CREATE UNIQUE INDEX IF NOT EXISTS active_sos ON sos_events((1)) WHERE status != 'RESOLVED';
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
        CREATE TABLE IF NOT EXISTS llm_cache(key TEXT PRIMARY KEY,reply TEXT NOT NULL,model TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS api_budget(day TEXT NOT NULL,name TEXT NOT NULL,used INTEGER DEFAULT 0,PRIMARY KEY(day,name));
        """)

def rows(query, args=()):
    with connection() as db:
        return [dict(r) for r in db.execute(query,args)]

def insert(sql,args):
    with connection() as db:
        cur=db.execute(sql,args)
        return cur.lastrowid

def setting(key):
    found=rows("SELECT value FROM settings WHERE key=?", (key,))
    return found[0]["value"] if found else ""

def set_setting(key,value):
    insert("INSERT OR REPLACE INTO settings VALUES(?,?)",(key,value))

def records(shared_only=False):
    condition=" WHERE shared=1" if shared_only else ""
    return {name:rows("SELECT * FROM "+name+condition+" ORDER BY id DESC") for name in ("memories","life_stories")}

def reminder():
    with connection() as db:
        current=db.execute("SELECT * FROM reminders WHERE status='REMINDED' ORDER BY id DESC LIMIT 1").fetchone()
        if current:
            return dict(current)
        rid=db.execute("INSERT INTO reminders(title,remind_time) VALUES('用药提醒',time('now','localtime'))").lastrowid
        db.execute("UPDATE reminders SET status='REMINDED' WHERE id=?",(rid,))
        return dict(db.execute("SELECT * FROM reminders WHERE id=?",(rid,)).fetchone())

def pending_reminder():
    return next(iter(rows("SELECT * FROM reminders WHERE status='REMINDED' ORDER BY id LIMIT 1")),None)

def confirm_reminder(rid):
    with connection() as db:
        return db.execute("UPDATE reminders SET status='CONFIRMED' WHERE id=? AND status='REMINDED'",(rid,)).rowcount==1

def reset():
    with connection() as db:
        for name in ("memories","life_stories","sos_events","reminders","settings"):
            db.execute("DELETE FROM "+name)

