import multiprocessing
import os
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.request import urlopen

def main():
    import uvicorn
    root=Path(os.environ.get("KANSHAN_ROOT",Path(__file__).resolve().parent))
    os.environ["KANSHAN_ROOT"]=str(root)
    sys.path.insert(0,str(root))
    from backend.main import app
    port=int(os.getenv("KANSHAN_PORT","8765"))
    url="http://127.0.0.1:"+str(port)
    def ours():
        try:
            with urlopen(url+"/api/status",timeout=.6) as r:
                return b"kanshan-banlao" in r.read()
        except OSError: return False
    if ours():
        if "--no-browser" not in sys.argv: webbrowser.open(url)
        return
    if "--no-browser" not in sys.argv:
        def launch():
            for _ in range(60):
                if ours(): webbrowser.open(url); break
                time.sleep(.25)
        threading.Thread(target=launch,daemon=True).start()
    print("看山伴老  "+url,flush=True)
    uvicorn.run(app,host="127.0.0.1",port=port,ws="websockets-sansio",ws_max_size=65536,loop="asyncio",http="h11")
if __name__=="__main__":
    multiprocessing.freeze_support()
    main()

