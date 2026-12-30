"""Marks of the viewer and the harvested pools -> complete picks for finalize.py.

Usage: python3 scripts/media_factory/assemble.py <f1db.zip> <inventory.json> <marks.txt> <names.json> <out picks.json> <pool.json> [<external pool.json>]
A mark is described in describe.py; a line "p: 12 14 15" gives the same view to many pictures. Numbers from 90000 belong to the external pool.
Problems are printed and never written: a picture without a Ukrainian name, with a wrong link or from a barred source stays out.
"""
import json
import re
import sys

import describe
import finalize


def lines(path):
    for line in open(path):
        line = line.split("#")[0].strip()
        many = re.match(r"([a-z*?+-]+): (.*)", line)
        yield from ([f"{n} {many[1]}" for n in many[2].split()] if many else [line] if line else [])


def main():
    archive, inventory, marks, names, out, *pools = sys.argv[1:]
    data, facts = describe.Archive(archive, names), finalize.Facts(archive)
    writer, people = describe.Writer(data), {v: k for k, v in json.load(open(inventory))["drivers"].items()}
    files = {i + 90000 * n: r for n, path in enumerate(pools) for i, r in enumerate(json.load(open(path))["files"])}
    picks, seen, missing, problems = [], set(), set(), []
    for line in lines(marks):
        number = int(line.split()[0])
        if number in seen or number not in files:
            problems.append((line, "marked twice" if number in seen else "no such file"))
            continue
        seen.add(number)
        record = files[number]
        try:
            pick = describe.pick(line, record, data, writer, people)
        except (KeyError, ValueError, TypeError, IndexError) as error:
            name = re.search(r"no Ukrainian name for ([\w-]+)", str(error))
            missing.add(name[1]) if name else problems.append((line, repr(error)))
            continue
        found = ["barred source"] if finalize.barred_source(f"{record['creator']} {record['credit']}", []) else facts.problems(pick)
        if found:
            problems.append((line, found))
        else:
            picks.append({**pick, "n": number})
    json.dump(picks, open(out, "w"), ensure_ascii=False)
    print(len(picks), "picks; Ukrainian names missing:", " ".join(sorted(missing)) or "none")
    for problem in problems:
        print("!", *problem)


if __name__ == "__main__":
    main()
