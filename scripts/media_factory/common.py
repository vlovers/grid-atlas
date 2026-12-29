"""Shared parts of the media factory: polite cached HTTP, F1DB identities, licence rules."""
import hashlib
import html
import json
import os
import re
import threading
import time
import unicodedata
import zipfile
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / ".grid-atlas" / "media"
API = "https://commons.wikimedia.org/w/api.php"
# A generic client name: no personal or project details leave the machine.
AGENT = os.environ.get("MEDIA_FACTORY_UA", "archive-media-check/0.1")
_lock = threading.Lock()
_next = [0.0]
STATS = {"requests": 0, "cached": 0, "bytes": 0, "waits": 0, "waited_s": 0}


def retry_pause(header, attempt):
    """The server's own pause is kept in full; repeated refusals make it longer, never shorter."""
    own = min(120, 3 * 2 ** attempt)
    return max(int(header), own) if header and header.isdigit() else own


def fetch(url, pace=1.0, limit=60_000_000, tries=8):
    """GET with one global pace and a size bound. When the server says wait, every thread waits."""
    for attempt in range(tries):
        with _lock:
            wait = _next[0] - time.monotonic()
            _next[0] = max(time.monotonic(), _next[0]) + pace
        if wait > 0:
            time.sleep(wait)
        try:
            with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=60) as response:
                body = response.read(limit + 1)
            if len(body) > limit:
                raise ValueError(f"over {limit} bytes: {url}")
            STATS["requests"] += 1
            STATS["bytes"] += len(body)
            return body
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == tries - 1:
                raise
            pause = retry_pause(error.headers.get("Retry-After"), attempt)
            STATS["waits"] += 1
            STATS["waited_s"] += pause
            with _lock:
                _next[0] = max(_next[0], time.monotonic() + pause)
        except (URLError, TimeoutError, ConnectionError):
            if attempt == tries - 1:
                raise
            time.sleep(3 * 2 ** attempt)


def api(host=None, **params):
    """One API call to Commons or to another wiki, cached on disk so that a repeated run costs nothing."""
    query = urlencode(sorted({"format": "json", "formatversion": 2, "maxlag": 5, **params}.items()))
    path = WORK / "cache" / (hashlib.sha256(((host or "") + query).encode()).hexdigest()[:24] + ".json")
    if path.exists():
        STATS["cached"] += 1
        return json.loads(path.read_text())
    for attempt in range(6):
        data = json.loads(fetch((f"https://{host}/w/api.php" if host else API) + "?" + query))
        if data.get("error", {}).get("code") not in ("maxlag", "cirrussearch-too-busy-error"):
            break
        if attempt == 1 and data["error"]["code"].startswith("cirrus"):
            # a full-text search that is refused twice is left for another day
            break
        time.sleep(15 * (attempt + 1))
    if "error" in data:
        raise RuntimeError(data["error"])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False))
    return data


def f1db(archive, name):
    with zipfile.ZipFile(archive) as bundle:
        return json.loads(bundle.read(f"f1db-{name}.json"))


def plain(value):
    """HTML metadata to one line of text."""
    value = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", value or "", flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", value))).strip()


# the least original size in pixels, longer and shorter side, for every purpose. A large cover needs a large file. A picture of a rare
# subject may be small, but it is never enlarged: it can only be a portrait, an editorial picture or a thumbnail at its own size.
SIZES = {"hero": (1500, 800), "editorial": (1000, 640), "gallery": (1000, 640), "portrait": (450, 300), "thumbnail": (300, 220)}


def fits(role, width, height):
    long, short = SIZES[role]
    return max(width, height) >= long and min(width, height) >= short


def fold(value):
    """Lower-case ASCII words, for comparing names."""
    value = value.replace("ø", "o").replace("Ø", "O").replace("ß", "ss").replace("ł", "l")
    value = "".join(c for c in unicodedata.normalize("NFKD", value).lower() if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


CC = re.compile(r"^CC BY(-SA)? (1\.0|2\.0|2\.5|3\.0|4\.0)( [a-z]{2,3})?$", re.I)


def licence(meta):
    """(identifier, url) for a licence that allows commercial use and cropping, else None.

    NonCommercial, NoDerivatives, GFDL-only and unknown terms never pass.
    """
    name = plain(meta.get("LicenseShortName", {}).get("value"))
    url = plain(meta.get("LicenseUrl", {}).get("value")).replace("http://", "https://")
    if CC.match(name):
        return name, url or None
    if name in ("CC0", "CC0 1.0"):
        return "CC0 1.0", url or "https://creativecommons.org/publicdomain/zero/1.0/"
    if name.lower() in ("public domain", "pdm-owner", "pdm 1.0"):
        return "Public domain", url or None
    return None
