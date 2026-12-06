"""Search the local reference cards or the Zhihu Open Platform from the server."""

import asyncio
import html
import os
import re
import time
from typing import Annotated, Literal
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from .agent_core import read_data

router = APIRouter(prefix="/api/knowledge")
SEARCH_LIMIT = 6
ENDPOINTS = {"zhihu": "zhihu_search", "web": "global_search"}


class SearchRequest(BaseModel):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    scope: Literal["local", "zhihu", "web", "both"] = "local"


def access_secret():
    return os.getenv("ZHIHU_ACCESS_SECRET", "").strip()


def local_results(query):
    cards = []
    for item in read_data("science_notes.json"):
        name, url = item["source"].rsplit(" ", 1)
        if query in name or query in item["fact"] or re.search(item["topic"], query):
            cards.append({"title": name, "author": "本地科普资料", "summary": item["fact"], "url": url})
    for item in read_data("zhihu_kb.json"):
        if any(query in item[key] for key in ("title", "answer", "source")) or any(
            word in query for word in item["words"]
        ):
            cards.append({"title": item["title"], "author": item["source"],
                          "summary": item["answer"], "url": item["url"]})
    return cards[:SEARCH_LIMIT]


def result_card(item):
    if not isinstance(item, dict):
        return None
    url = str(item.get("Url") or "")
    try:
        parsed = urlsplit(url)
        if parsed.scheme not in {"https", "http"} or not parsed.hostname or parsed.username is not None:
            return None
    except ValueError:
        return None

    title = html.unescape(str(item.get("Title") or "")).strip()
    if not title:
        return None
    summary = html.unescape(re.sub(r"</?em>", "", str(item.get("ContentText") or ""), flags=re.I))
    return {"title": title[:180], "author": str(item.get("AuthorName") or parsed.hostname)[:120],
            "summary": summary.strip()[:500], "url": url, "domain": parsed.hostname}


async def search_source(client, source, query):
    items = []
    try:
        response = await client.get(ENDPOINTS[source], params={"Query": query, "Count": SEARCH_LIMIT},
                                    headers={"X-Request-Timestamp": str(int(time.time()))})
        response.raise_for_status()
        payload = response.json()
        data = payload.get("Data")
        code = payload.get("Code")
        if code in (20001, 30001):
            return {"source": source, "status": "auth" if code == 20001 else "limited", "items": []}
        if code != 0 or not isinstance(data, dict) or not isinstance(data.get("Items"), list):
            raise ValueError("Invalid search response")
        items = [card for item in data["Items"][:SEARCH_LIMIT] if (card := result_card(item))]
    except httpx.HTTPStatusError as exc:
        status = {401: "auth", 403: "auth", 429: "limited"}.get(exc.response.status_code, "unavailable")
    except (httpx.HTTPError, AttributeError, ValueError):
        status = "unavailable"
    else:
        status = "ok"
    return {"source": source, "status": status, "items": items}


@router.get("/status")
def status():
    return {"online_configured": bool(access_secret())}


@router.post("/search")
async def search(request: SearchRequest):
    if request.scope == "local":
        return {"groups": [{"source": "local", "status": "ok", "items": local_results(request.query)}]}

    sources = tuple(ENDPOINTS) if request.scope == "both" else (request.scope,)
    secret = access_secret()
    if not secret:
        return {"groups": [{"source": source, "status": "not_configured", "items": []} for source in sources]}

    async with httpx.AsyncClient(
        base_url="https://developer.zhihu.com/api/v1/content/",
        headers={"Authorization": f"Bearer {secret}", "Content-Type": "application/json"},
        timeout=8,
        trust_env=False,
    ) as client:
        groups = await asyncio.gather(*(search_source(client, source, request.query) for source in sources))
    return {"groups": groups}
