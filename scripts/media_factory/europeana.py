"""Pictures of the museums and archives in Europeana, for the subjects without a picture.

Usage: EUROPEANA_API_KEY=... python3 scripts/media_factory/europeana.py <plan.json> <out items.json> [--rows 60]
The plan is the one gap_plan.py writes; the result goes to external.py as --heritage. Without a key the program says so and stops: other sources go on.
Europeana holds records of thousands of institutions, so the rights are read twice: in the search result and again on the very file (WebResource).
The stricter statement wins. The key is read from the environment only and never reaches the cache, the output or an error message.
"""
import argparse
import hashlib
import json
import os
import re
import sys
from urllib.parse import quote, urlencode

from collect import AGENCY, NOT_PHOTO, RACING
from common import WORK, fetch, fold

API = "https://api.europeana.eu/record"
FREE = ((re.compile(r"creativecommons\.org/publicdomain/mark/1\.0"), "Public domain"), (re.compile(r"creativecommons\.org/publicdomain/zero/1\.0"), "CC0 1.0"))
CC = re.compile(r"creativecommons\.org/licenses/(by|by-sa)/(1\.0|2\.0|2\.5|3\.0|4\.0)(?:/([a-z]{2}))?/?$")


def licence(uri):
    """(name, address) of a licence the library accepts, or None: "in copyright", NC, ND and "no copyright - contractual restrictions" are refused."""
    uri = (uri or "").strip()
    for pattern, name in FREE:
        if pattern.search(uri):
            return name, uri.replace("http://", "https://")
    found = CC.search(uri)
    return (f"CC {found[1].upper()} {found[2]}" + (f" {found[3]}" if found[3] else ""), uri.replace("http://", "https://")) if found else None


def call(path, **params):
    query = urlencode(sorted(params.items()), quote_via=quote)
    cached = WORK / "cache" / ("eu-" + hashlib.sha256((path + query).encode()).hexdigest()[:24] + ".json")
    if cached.exists():
        return json.loads(cached.read_text())
    key = os.environ["EUROPEANA_API_KEY"]
    try:
        body = fetch(f"{API}{path}?{query}&wskey={quote(key)}", pace=.5, limit=20_000_000, tries=4)
    except Exception as error:
        raise SystemExit("Europeana: " + str(error).replace(key, "***").replace(quote(key), "***")) from None
    cached.parent.mkdir(parents=True, exist_ok=True)
    cached.write_bytes(body)
    return json.loads(body)


def first(value):
    """Europeana gives lists and {language: [values]}; the first plain text is enough."""
    if isinstance(value, dict):
        value = [v for values in value.values() for v in (values if isinstance(values, list) else [values])]
    return str(value[0]) if isinstance(value, list) and value else value if isinstance(value, str) else ""


def candidate(item, row):
    """A search result that may be offered, or the reason for refusing it."""
    rights = licence(first(item.get("rights")))
    if not rights:
        return None, "rights"
    title, creator, holder = first(item.get("title")), first(item.get("dcCreator")), first(item.get("dataProvider"))
    text = " ".join([title, first(item.get("dcDescription")), " ".join(map(str, item.get("edmConceptPrefLabelLangAware", {}).get("en", [])))])
    if not item.get("edmIsShownBy"):
        return None, "no file"
    if row.get("must") and not re.search(row["must"], fold(text)):
        return None, "subject not named"
    if not RACING.search(fold(text)):
        return None, "nothing about racing"
    if AGENCY.search(f"{creator} {holder} {title}") or NOT_PHOTO.search(title):
        return None, "agency or not a photograph"
    return {"title": title, "page_url": first(item.get("edmIsShownAt")) or f"https://www.europeana.eu/item{item['id']}", "file_url": first(item["edmIsShownBy"]), "licence": rights[0], "licence_url": rights[1], "creator": creator or None,
            "index": f"Europeana record {item['id']}", "index_name": "Europeana", "provider": holder, "description": first(item.get("dcDescription"))[:600], "taken": first(item.get("year")), "subject": row["subject"], "europeana": item["id"]}, None


def confirmed(record, answer):
    """The rights of the file itself. None when the file is stricter than its record or the institution states nothing for it."""
    for group in answer.get("object", {}).get("aggregations", []):
        whole = first(group.get("edmRights"))
        for web in group.get("webResources", []):
            if web.get("about") == record["file_url"]:
                own = first(web.get("webResourceEdmRights")) or whole
                exact, stated = licence(own), licence(whole)
                return {**record, "licence": exact[0], "licence_url": exact[1]} if exact and stated else None
        if group.get("edmIsShownBy") == record["file_url"]:
            exact = licence(whole)
            return {**record, "licence": exact[0], "licence_url": exact[1]} if exact else None
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("plan"), parser.add_argument("out"), parser.add_argument("--rows", type=int, default=60)
    args = parser.parse_args()
    if not os.environ.get("EUROPEANA_API_KEY"):
        sys.exit("EUROPEANA_API_KEY is not set: a free key is given at https://apis.europeana.eu. Other sources do not need it.")
    kept, reasons, seen = [], {}, set()
    for row in json.load(open(args.plan)):
        for words in row.get("search", []):
            answer = call("/v2/search.json", query=words, qf="TYPE:IMAGE", reusability="open", media="true", rows=args.rows, profile="rich")
            for item in answer.get("items", []):
                record, reason = candidate(item, row)
                if record and record["file_url"] not in seen:
                    seen.add(record["file_url"])
                    record = confirmed(record, call(f"/v2{item['id']}.json"))
                    reason = None if record else "rights of the file"
                if record:
                    kept.append(record)
                elif reason:
                    reasons[reason] = reasons.get(reason, 0) + 1
    json.dump(kept, open(args.out, "w"), ensure_ascii=False, indent=1)
    print(len(kept), "offered;", reasons)


if __name__ == "__main__":
    main()
