"""One folder with everything that is needed to restore the media library on another computer.

make:    python3 scripts/media_factory/backup.py make <new folder> <checkout of the site> <f1db.zip>... [--decisions file]...
check:   python3 backup.py check <folder>              reads every file again, also from an external disk
restore: python3 backup.py restore <folder> <new empty folder>
Archives stay below 4 GB, so that a disk of any format takes them.
"""
import csv
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
LIMIT = 4_000_000_000
README = """Медіатека Grid Atlas: резервна копія
Версія: {tag}, коміт {commit}. Записів: {count}. Усі записи мають стан candidate, права не підтверджено.

repository.bundle   код, записи, докази прав, інструкції та вся історія гілки {branch}
rights.csv          таблиця доказів прав, відкривається в Excel або Numbers
records/            записи медіатеки, докази й production-реєстр сайту на момент копії
web.tar             файли, які бачить рецензент; їхні SHA-256 записано в доказах
originals.tar       завантажені з джерел файли (повні оригінали або найбільші готові копії Commons)
source-answers.tar  збережені відповіді Commons та інших джерел: автор, ліцензія, опис на день збору
f1db/               випуски F1DB, за якими перевірено зв'язки
pages.tar           сторінки приймання та пакет для UI без файлів фото
decisions/          файли рішень; їх зберігає людина кнопкою «Зберегти у файл»

Перевірити копію після перенесення:   python3 backup.py check .
Відновити в нову порожню папку:       python3 backup.py restore . /шлях/до/нової/папки

Рішення про фото живуть у браузері. Копіюйте сюди, у decisions/, кожен новий файл decisions-РРРР-ММ-ДД.json.
Нові файли в decisions/ не входять до SHA256SUMS і перевірці не заважають.
"""


def digest(path):
    total = hashlib.sha256()
    with open(path, "rb") as file:
        while block := file.read(1 << 20):
            total.update(block)
    return total.hexdigest()


def pack(target, files):
    """A plain archive: pictures do not get smaller by compression."""
    with tarfile.open(target, "w") as archive:
        for path, name in files:
            archive.add(path, arcname=name, recursive=False)
    if target.stat().st_size >= LIMIT:
        raise SystemExit(f"{target.name} is too large for some disks")
    return len(files)


def parts(root):
    base = root / "docs/media/media-factory"
    return [base / "batch-500", *sorted((base / "library").iterdir())]


def make(root, out, site, releases, decisions):
    git = lambda *a, at=root: subprocess.run(["git", *a], cwd=at, check=True, capture_output=True, text=True).stdout.strip()
    if git("status", "--porcelain"):
        raise SystemExit("commit first: the copy must match one version")
    if out.exists():
        raise SystemExit(f"{out} exists already")
    work = root / ".grid-atlas/media"
    (out / "records").mkdir(parents=True), (out / "f1db").mkdir(), (out / "decisions").mkdir()
    branch, commit, tag = git("branch", "--show-current"), git("rev-parse", "HEAD"), git("describe", "--tags", "--match", "media-library-*", "--abbrev=0")
    git("bundle", "create", str(out / "repository.bundle"), branch, tag)
    rows, web, originals, wrong = [], [], [], []
    for part in parts(root):
        shutil.copytree(part, out / "records" / part.name)
        proof = {e["id"]: e for e in json.loads((part / "evidence.json").read_text())["entries"]}
        for a in json.loads((part / "candidates.json").read_text())["assets"]:
            e, sha1 = proof[a["id"]], re.search(r"SHA-1 (\w{40})", a["source_revision"])[1]
            file = work / "web" / f"{a['id']}.webp"
            if digest(file) != e["web"]["sha256"]:
                wrong.append(a["id"])
            web += [(file, f"web/{file.name}"), (work / "web/small" / file.name, f"web/small/{file.name}")]
            found = sorted((work / "originals").glob(f"{sha1}[.-]*"))
            originals += [(p, f"originals/{p.name}") for p in found]
            rows.append([a["id"], a["subject"]["type"], a["subject"]["id"], a["historical_context"]["year"], a["creator"], a["attribution"], a["license"]["identifier"], a["license"]["url"], a["file_page_url"], a["source_url"], e["evidence_level"], " ".join(e["checks"]),
                         a["rights_note"], " | ".join(a["license"]["restrictions"]), a["source_revision"], a["inspected_on"], e["web"]["sha256"], " ".join(p.name for p in found), a["status"], a["caption"]["uk"]])
    if wrong:
        raise SystemExit(f"files that are not the ones in the records: {wrong[:10]}")
    with open(out / "rights.csv", "w", encoding="utf-8-sig", newline="") as file:
        table = csv.writer(file)
        table.writerow("id type subject year creator attribution licence licence_url file_page source evidence_level open_checks rights_note restrictions source_revision inspected_on sha256 files_from_source status caption_uk".split())
        table.writerows(rows)
    registry = out / "records/site-registry"
    registry.mkdir()
    for name in ("apps/web/src/components/media/publication.json", "apps/web/src/components/media/registry.ts", "docs/media/pilot-identities.json"):
        shutil.copy2(site / name, registry)
    (registry / "COMMIT").write_text(git("rev-parse", "HEAD", at=site) + "\n")
    for name in ("index.json", "sources.json"):
        web.append((work / "web" / name, f"web/{name}"))
    tree = lambda folder, skip=(): [(p, str(p.relative_to(work))) for p in sorted((work / folder).rglob("*")) if p.is_file() and p.relative_to(work / folder).parts[0] not in skip]
    counts = {"web.tar": pack(out / "web.tar", web), "originals.tar": pack(out / "originals.tar", sorted(set(originals), key=lambda x: x[1])), "source-answers.tar": pack(out / "source-answers.tar", tree("cache")),
              "pages.tar": pack(out / "pages.tar", [(work / n, n) for n in ("acceptance.html", "review.html")] + tree("ui-package", ("media", "thumbnails")))}
    for i, path in enumerate(releases):
        shutil.copy2(path, out / "f1db" / f"{i + 1}-{path.parent.name}-{path.name}")
    for path in decisions:
        shutil.copy2(path, out / "decisions")
    shutil.copy2(__file__, out / "backup.py")
    (out / "README.txt").write_text(README.format(tag=tag, commit=commit, branch=branch, count=len(rows)))
    files = sorted(p for p in out.rglob("*") if p.is_file() and p.parent.name != "decisions")
    (out / "SHA256SUMS").write_text("".join(f"{digest(p)}  {p.relative_to(out).as_posix()}\n" for p in files))
    no_source = sum(not r[17] for r in rows)
    print(len(rows), "records;", counts, "; records without a file from the source:", no_source)


def check(folder):
    lines = [line.split("  ", 1) for line in (folder / "SHA256SUMS").read_text().splitlines()]
    wrong = [name for total, name in lines if not (folder / name).is_file() or digest(folder / name) != total]
    print("\n".join(["damaged or absent:", *wrong]) if wrong else f"all {len(lines)} files are whole")
    return not wrong


def restore(folder, target):
    if target.exists() and any(target.iterdir()):
        raise SystemExit("the folder must be new or empty")
    if not check(folder):
        raise SystemExit("the copy is damaged, nothing was restored")
    branch = re.search(r"гілки (\S+)", (folder / "README.txt").read_text())[1]
    subprocess.run(["git", "clone", "-q", "--branch", branch, str((folder / "repository.bundle").resolve()), str(target)], check=True)
    work = target / ".grid-atlas/media"
    work.mkdir(parents=True)
    for name in ("web", "originals", "source-answers", "pages"):
        with tarfile.open(folder / f"{name}.tar") as archive:
            archive.extractall(work, filter="data")
    wrong = [e["id"] for part in parts(target) for e in json.loads((part / "evidence.json").read_text())["entries"] if digest(work / "web" / f"{e['id']}.webp") != e["web"]["sha256"]]
    print("restored to", target, "; pictures that differ from the records:", len(wrong))
    return not wrong


if __name__ == "__main__":
    args = sys.argv[1:]
    chosen = []
    while "--decisions" in args:
        at = args.index("--decisions")
        chosen.append(Path(args[at + 1]))
        del args[at:at + 2]
    if args[:1] == ["make"] and len(args) > 3:
        make(HERE.parents[1], Path(args[1]), Path(args[2]), [Path(a) for a in args[3:]], chosen)
    elif args[:1] == ["check"] and len(args) == 2:
        sys.exit(not check(Path(args[1])))
    elif args[:1] == ["restore"] and len(args) == 3:
        sys.exit(not restore(Path(args[1]), Path(args[2])))
    else:
        raise SystemExit(__doc__)
