"""From a short mark of the person who looked at a picture to a complete record: links, facts, texts, roles, tobacco mark.

A mark is one line: <number> <view>[flags] [key=value ...]
  views: p portrait, h in the cockpit or helmet, c car on track, k car in the pits or garage, m car on show, g people, b podium,
         s start or field, w damaged car, t circuit, a circuit from the air
  flags: * recommended cover, w usable as a wide cover, v usable as a tall cover, x tobacco seen, ? person not confirmed, + outstanding, - weak but rare
  keys:  d drivers, c constructors, k circuit, r race id or -, y year, car chassis name or -, s subject type:id, uk/en an extra sentence (underscores are spaces)
Every fact in the texts comes from the pinned F1DB; who and what is shown comes from the categories of the source.
"""
import collections
import json
import re
from pathlib import Path

from common import ROOT, f1db, fits, fold

GP = dict(x.split("=") for x in """70th-anniversary=Гран-прі 70-річчя Формули-1|abu-dhabi=Гран-прі Абу-Дабі|argentina=Гран-прі Аргентини|australia=Гран-прі Австралії|austria=Гран-прі Австрії|azerbaijan=Гран-прі Азербайджану|bahrain=Гран-прі Бахрейну|barcelona-catalunya=Гран-прі Барселони-Каталунії|belgium=Гран-прі Бельгії|brazil=Гран-прі Бразилії|caesars-palace=Гран-прі «Сізарс-Пелес»|canada=Гран-прі Канади|china=Гран-прі Китаю|dallas=Гран-прі Далласа|detroit=Гран-прі Детройта|eifel=Гран-прі Айфеля|emilia-romagna=Гран-прі Емілії-Романьї|europe=Гран-прі Європи|france=Гран-прі Франції|germany=Гран-прі Німеччини|great-britain=Гран-прі Великої Британії|hungary=Гран-прі Угорщини|india=Гран-прі Індії|indianapolis=«500 миль Індіанаполіса»|italy=Гран-прі Італії|japan=Гран-прі Японії|korea=Гран-прі Кореї|las-vegas=Гран-прі Лас-Вегаса|luxembourg=Гран-прі Люксембургу|malaysia=Гран-прі Малайзії|mexico=Гран-прі Мексики|miami=Гран-прі Маямі|monaco=Гран-прі Монако|morocco=Гран-прі Марокко|netherlands=Гран-прі Нідерландів|pacific=Гран-прі Тихого океану|pescara=Гран-прі Пескари|portugal=Гран-прі Португалії|qatar=Гран-прі Катару|russia=Гран-прі Росії|sakhir=Гран-прі Сахіра|san-marino=Гран-прі Сан-Марино|sao-paulo=Гран-прі Сан-Паулу|saudi-arabia=Гран-прі Саудівської Аравії|singapore=Гран-прі Сингапуру|south-africa=Гран-прі Південної Африки|spain=Гран-прі Іспанії|styria=Гран-прі Штирії|sweden=Гран-прі Швеції|switzerland=Гран-прі Швейцарії|turkey=Гран-прі Туреччини|tuscany=Гран-прі Тоскани|united-states-west=Гран-прі США-Захід|united-states=Гран-прі США|mexico-city=Гран-прі Мехіко""".split("|"))
MONTHS_UK = "січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня".split()
MONTHS_EN = "January February March April May June July August September October November December".split()
ORDINAL_UK = "перше друге третє четверте п'яте шосте сьоме восьме дев'яте десяте".split()
EVENTS = [(re.compile(p, re.I), uk, en) for p, uk, en in (
    (r"paris motor show|mondial de l.automobile", "Паризький автосалон", "Paris Motor Show"),
    (r"goodwood festival of speed", "Фестиваль швидкості в Гудвуді", "Goodwood Festival of Speed"), (r"goodwood revival", "Goodwood Revival", "Goodwood Revival"),
    (r"silverstone classic|silverstone festival", "історичний фестиваль у Сільверстоуні", "Silverstone historic festival"), (r"donington grand prix collection", "музей Donington Grand Prix Collection", "Donington Grand Prix Collection"),
    (r"museo (enzo )?ferrari|galleria ferrari|ferrari museum", "музей Ferrari", "Ferrari museum"), (r"honda collection hall", "музей Honda Collection Hall", "Honda Collection Hall"),
    (r"monaco historic|grand prix (de monaco )?historique", "Історичний Гран-прі Монако", "Historic Grand Prix of Monaco"), (r"autosport international|nec classic", "автомобільна виставка в Бірмінгемі", "motor show in Birmingham"),
    (r"r[eé]tromobile", "виставка Rétromobile в Парижі", "Rétromobile show, Paris"), (r"beaulieu", "Національний автомобільний музей у Болью", "National Motor Museum, Beaulieu"),
    (r"nationale? de l'automobile|cit[eé] de l'automobile", "автомобільний музей у Мюлузі", "Cité de l'Automobile, Mulhouse"), (r"barber vintage", "музей Barber Vintage Motorsports", "Barber Vintage Motorsports Museum"),
    (r"technik museum|technikmuseum", "технічний музей у Німеччині", "technical museum in Germany"), (r"museo nazionale dell'automobile", "автомобільний музей у Турині", "Museo Nazionale dell'Automobile, Turin"),
    (r"laguna seca|monterey|rolex monterey", "історичні гонки в Лагуна-Сека", "Laguna Seca historic races"), (r"festival automobile international", "Міжнародний автомобільний фестиваль у Парижі", "Festival automobile international, Paris"),
    (r"24 (hours|heures) (of |du )?le mans", "«24 години Ле-Мана»", "24 Hours of Le Mans"), (r"essen motor show", "автосалон в Ессені", "Essen Motor Show"), (r"brooklands museum", "музей Бруклендс", "Brooklands Museum"),
    (r"race of champions", "«Гонка чемпіонів»", "Race of Champions"), (r"international trophy", "International Trophy у Сільверстоуні", "International Trophy, Silverstone"), (r"formula e\b", "гонки Формули E", "Formula E event"))]
# liveries that carried tobacco names; a picture from these years is held for a separate check even when nothing can be read at preview size
TOBACCO = [tuple(x.split(":")) for x in """mclaren:1974:1996:Marlboro|mclaren:1997:2005:West|ferrari:1973:2010:Marlboro|lotus:1968:1971:Gold Leaf|lotus:1972:1978:John Player Special|lotus:1981:1986:John Player Special|lotus:1987:1990:Camel|williams:1991:1993:Camel|williams:1994:1997:Rothmans|williams:1998:1999:Winfield|benetton:1989:1993:Camel|benetton:1994:2001:Mild Seven|renault:2002:2006:Mild Seven|bar:1999:2005:Lucky Strike|honda:2006:2006:Lucky Strike|jordan:1991:1991:Marlboro|jordan:1993:1995:Barclay|jordan:1996:2005:Benson & Hedges|ligier:1976:1995:Gitanes|prost:1997:2000:Gauloises|arrows:1984:1986:Barclay|zakspeed:1985:1989:West|brm:1972:1974:Marlboro|iso-marlboro:1973:1974:Marlboro|alfa-romeo:1980:1983:Marlboro|tyrrell:1992:1994:Cabin|shadow:1978:1980:Samson|hill:1975:1975:Embassy|embassy-hill:1975:1975:Embassy|lola:1974:1974:Embassy|lola:1993:1993:Chesterfield|dallara:1988:1992:Marlboro|bms-scuderia-italia:1988:1993:Marlboro|surtees:1977:1978:Chesterfield|minardi:1993:1995:Marlboro|march:1977:1977:Rothmans|toyota:2002:2005:Marlboro""".split("|")]


def count_uk(n, one, few, many):
    return f"{n} {one if n % 10 == 1 and n % 100 != 11 else few if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else many}"


ORDINAL_PLACE = "першому другому третьому четвертому п'ятому шостому сьомому восьмому дев'ятому десятому".split()
# what a picture shows and when it was made; a later run, an exhibit or a replica is never presented as a picture of its time
PICTURE = {"period_race": ("знімок із гоночного вікенду", "taken at the race meeting"), "period": ("знімок того часу", "period picture"), "career": ("пілот у роки кар'єри", "driver during the career"),
           "before_career": ("пілот до дебюту в чемпіонаті світу", "driver before the championship debut"), "after_career": ("пілот після завершення кар'єри", "driver after the career"),
           "modern_run": ("сучасний знімок історичного боліда", "modern picture of a historic car"), "exhibit": ("експонат або болід поза трасою, сучасний знімок", "exhibit or parked historic car, modern picture"),
           "replica": ("репліка, не оригінал", "replica, not the original"), "circuit": ("траса", "circuit"), "undated": ("рік знімка невідомий", "year of the picture unknown")}


def picture_type(view, year, race, drivers, model, teams, archive, replica=False, later_run=False):
    if replica or later_run:
        return "replica" if replica else "modern_run"
    if view in "ta":
        return "circuit"
    if race and view != "m":
        return "period_race"
    if not year:
        return "undated"
    if view in "phgb" and drivers:
        spans = [(min(y), max(y)) for y in (archive.started.get(d) or archive.active.get(d) for d in drivers) if y]
        if not spans:
            return "period"
        if any(a <= year <= b for a, b in spans):
            return "career"
        return "after_career" if all(year > b for _, b in spans) else "before_career" if all(year < a for a, _ in spans) else "career"
    years = (archive.model_years.get(model) if model else None) or {y for t in teams for y in archive.active.get("team:" + t, ())}
    if not years and view == "m":
        years = {y for d in drivers for y in archive.active.get(d, ())}
    if years and year > max(years) + 1:
        return "exhibit" if view == "m" else "modern_run"
    return "period"


def span(years):
    first, last = min(years), max(years)
    return str(first) if first == last else f"{first}–{last}"


class Archive:
    def __init__(self, archive, extra_names=None):
        load = lambda name: f1db(archive, name)
        self.drivers, self.teams = {d["id"]: d for d in load("drivers")}, {c["id"]: c for c in load("constructors")}
        self.circuits, self.races = {c["id"]: c for c in load("circuits")}, {str(r["id"]): r for r in load("races")}
        self.chassis = {c["fullName"]: c for c in load("chassis")}
        self.gp_en = {g["id"]: g["fullName"] for g in load("grands-prix")}
        self.model_years, by_id = collections.defaultdict(set), {c["id"]: n for n, c in self.chassis.items()}
        for row in load("seasons-entrants-chassis"):
            self.model_years[by_id.get(row["chassisId"])].add(row["year"])
        self.results, self.active = collections.defaultdict(list), collections.defaultdict(set)
        self.started = collections.defaultdict(set)
        self.present = collections.defaultdict(lambda: (set(), set()))
        for name in ("race-results", "qualifying-results", "pre-qualifying-results", "free-practice-1-results", "starting-grid-positions"):
            for r in load("races-" + name):
                entry, race = self.present[str(r["raceId"])], self.races[str(r["raceId"])]
                entry[0].add(r["driverId"]), entry[1].add(r["constructorId"])
                self.active[r["driverId"]].add(race["year"]), self.active["team:" + r["constructorId"]].add(race["year"])
                if name == "race-results" and r["positionText"] not in ("DNS", "DNQ", "DNPQ", "DNP"):
                    self.started[r["driverId"]].add(race["year"])
                if name == "race-results":
                    self.results[str(r["raceId"])].append(r)
        self.by_event = {f"{r['year']} {self.gp_en[r['grandPrixId']]}": i for i, r in self.races.items()}
        self.by_event |= {f"{r['year']} Indianapolis 500": i for i, r in self.races.items() if r["grandPrixId"] == "indianapolis"}
        glossary = json.loads((ROOT / "docs/editorial/names/uk-name-glossary.json").read_text())
        extra = json.loads(Path(extra_names).read_text())["drivers"] if extra_names and Path(extra_names).exists() else {}
        self.uk = {**extra, **glossary["drivers"]}
        self.uk_circuit = glossary["circuits"]
        # longest names first, so that "Ferrari 312 T2" wins over "Ferrari 312"
        self.models = {name.lower(): name for name in self.chassis}
        self.model = re.compile(rf"(?<!\w)({'|'.join(re.escape(m) for m in sorted(self.models, key=len, reverse=True))})(?!\w)")

    def result(self, race, driver):
        return next((r for r in self.results.get(race, []) if r["driverId"] == driver), None)

    def link(self, record, people):
        """Race, drivers, car, constructor, circuit and year as the categories of the source state them. people: category -> driver id."""
        cats, found = record["categories"], {"race": None, "drivers": [], "model": None, "teams": [], "circuit": None}
        events = [self.by_event[c] for c in cats if c in self.by_event]
        if len(set(events)) == 1:
            found["race"] = events[0]
        text = [record["title"], *cats]
        for c in cats:
            owner = re.search(r"^(.*?) of (.+?)(?: in \d{4})?$", c)
            plain = re.sub(r" (?:in \d{4}|\(racing driver\)|\(racecar driver\))$", "", c)
            for name in (c, plain, owner and owner[2]):
                if name in people and people[name] not in found["drivers"]:
                    found["drivers"].append(people[name])
        for c in text:
            clean = re.sub(r"^File:|[-_]", " ", c) if c is record["title"] else c
            named = self.model.search(clean.lower())
            model = self.models[named[1]] if named else None
            if model and (not found["model"] or len(model) > len(found["model"])):
                found["model"] = model
        if found["model"]:
            found["teams"] = [self.chassis[found["model"]]["constructorId"]]
        years = [int(y) for c in cats for y in re.findall(r"(?: in |^)((?:19|20)\d\d)\b", c) if not re.search(r"photographs|births|deaths|automobiles", c)]
        race_year = self.races[found["race"]]["year"] if found["race"] else None
        titled = re.search(r"\b(19[0-9]\d|20[0-2]\d)\b", record["title"])
        found["year"] = race_year or (collections.Counter(years).most_common(1)[0][0] if years else record["year"] or (int(titled[0]) if titled else None))
        return found


class Writer:
    """Neutral factual texts in two languages. No sentence says more than the source and F1DB do."""

    def __init__(self, archive):
        self.a = archive

    def name(self, driver, locale):
        if locale == "en":
            return self.a.drivers[driver]["name"]
        if driver not in self.a.uk:
            raise KeyError(f"no Ukrainian name for {driver}")
        return self.a.uk[driver]

    def day(self, date, locale):
        y, m, d = map(int, date.split("-"))
        return f"{d} {MONTHS_UK[m - 1]} {y} року" if locale == "uk" else f"{d} {MONTHS_EN[m - 1]} {y}"

    def place(self, x, locale):
        """Where and when, as a noun phrase without case government."""
        uk = locale == "uk"
        if x["race"]:
            r = self.a.races[x["race"]]
            gp = GP[r["grandPrixId"]] if uk else self.a.gp_en[r["grandPrixId"]].replace("Indianapolis Grand Prix", "Indianapolis 500")
            if x["date"]:
                return f"{gp}, {self.day(x['date'], locale)}"
            return f"{gp} {r['year']} року" if uk else f"{r['year']} {gp}"
        when = self.day(x["date"], locale) if x["date"] else (f"{x['year']} рік" if uk else str(x["year"])) if x["year"] else ("рік невідомий" if uk else "year unknown")
        where = x["event"][0 if uk else 1] if x["event"] else self.track(x["circuit"], locale) if x["circuit"] else None
        return f"{where}, {when}" if where else when

    def track(self, circuit, locale):
        return self.a.uk_circuit[circuit] if locale == "uk" else self.a.circuits[circuit]["name"]

    def career(self, driver, locale):
        d, years, uk = self.a.drivers[driver], self.a.started.get(driver) or self.a.active.get(driver), locale == "uk"
        if not years:
            return "Заявлявся на етапи чемпіонату світу." if uk and d["gender"] != "FEMALE" else "Заявлялася на етапи чемпіонату світу." if uk else "Entered world championship events."
        starts, wins, titles, best = d["totalRaceStarts"], d["totalRaceWins"], d["totalChampionshipWins"], d["bestRaceResult"]
        if not starts:
            return f"Участь у чемпіонаті світу без старту в гонці, {span(years)}." if uk else f"Entered the world championship in {span(years)} without a race start."
        parts = []
        if wins:
            parts.append(count_uk(wins, "перемога", "перемоги", "перемог") if uk else f"{wins} win{'s' * (wins != 1)}")
        if titles:
            parts.append(("титул чемпіона" if titles == 1 else count_uk(titles, "титул", "титули", "титулів") + " чемпіона") if uk else f"{titles} title{'s' * (titles != 1)}")
        if not wins and best:
            parts.append(f"найкращий результат: {ORDINAL_UK[best - 1] if best <= 10 else str(best) + '-те'} місце" if uk else f"best result: {self.ordinal(best)}")
        count = count_uk(starts, "старт", "старти", "стартів")
        head = f"На рахунку {count} {'в' if count.endswith('и') else 'у'} чемпіонаті світу ({span(years)})" if uk else f"{starts} world championship start{'s' * (starts != 1)} ({span(years)})"
        return ", ".join([head, *parts]) + "."

    @staticmethod
    def ordinal(n):
        return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"

    def finish(self, x, locale):
        if not x["race"] or len(x["drivers"]) != 1:
            return self.model(x, locale)
        r = self.a.result(x["race"], x["drivers"][0])
        if r and r["positionNumber"]:
            n = r["positionNumber"]
            she = self.a.drivers[x["drivers"][0]]["gender"] == "FEMALE"
            if n == 1:
                return ("Перемогла в цій гонці." if she else "Переміг у цій гонці.") if locale == "uk" else "Won the race."
            return f"Гонку {'закінчила' if she else 'закінчив'} на {ORDINAL_PLACE[n - 1] if n <= 10 else str(n) + '-му'} місці." if locale == "uk" else f"Finished the race {self.ordinal(n)}."
        if r and r["positionText"] == "DNF":
            return "До фінішу гонки болід не доїхав." if locale == "uk" else "Retired from the race."
        return ""

    def model(self, x, locale):
        years = self.a.model_years.get(x["model"]) if x["model"] else None
        if not years:
            return ""
        return f"Модель виступала в чемпіонаті світу {f'{min(years)} року' if len(years) == 1 else f'в {span(years)} роках'}." if locale == "uk" else f"The model raced in the world championship in {span(years)}."

    def winner(self, x, locale):
        first = [r for r in self.a.results.get(x["race"], []) if r["positionNumber"] == 1]
        if not first:
            return ""
        names = list(dict.fromkeys(self.name(r["driverId"], locale) for r in first))
        who = (" і " if locale == "uk" else " and ").join(names)
        team = self.a.teams[first[0]["constructorId"]]["name"]
        return f"Гонку {'виграв' if len(names) == 1 else 'виграли'} {who} на {team}." if locale == "uk" else f"The race was won by {who} for {team}."

    def when_made(self, x, locale):
        """One plain sentence when the picture is not a picture of its time."""
        uk, kind = locale == "uk", x.get("type")
        if kind == "after_career":
            return "Знято вже після останньої участі в чемпіонаті світу." if uk else "Taken after the last world championship entry."
        if kind == "before_career":
            return "Знято до дебюту в чемпіонаті світу." if uk else "Taken before the world championship debut."
        if kind == "modern_run":
            return "Сучасний знімок історичного боліда, не кадр із гонки того часу." if uk else "A modern picture of a historic car, not a picture from its racing days."
        if kind == "exhibit":
            return "Сучасний знімок: історичний болід на виставці або стоянці." if uk else "A modern picture: a historic car on display or parked."
        if kind == "replica":
            return "На знімку репліка, а не оригінальний болід." if uk else "The car is a replica, not the original."
        return ""

    def held(self, circuit, locale):
        rows = [r["year"] for r in self.a.races.values() if r["circuitId"] == circuit]
        return f"Гонок чемпіонату світу на цій трасі: {len(rows)} ({span(rows)})." if locale == "uk" else f"World championship races here: {len(rows)} ({span(rows)})."

    def texts(self, x, locale):
        """(alt, caption)"""
        uk, view, people = locale == "uk", x["view"], [self.name(d, locale) for d in x["drivers"]]
        who, car, place = ", ".join(people), x["model"] or (", ".join(self.a.teams[t]["name"] for t in x["teams"]) or None), self.place(x, locale)
        grey = ("Чорно-білий знімок: " if uk else "Black and white photograph: ") if x["grey"] else ""
        track = self.track(x["circuit"], locale) if x["circuit"] else ""
        if len(people) > 1 and view != "m":
            car = None
        driven = (f"{who} на {car}" if uk else f"{who} in {'the ' if x['model'] else 'a '}{car}") if who and car else who or car
        if view == "p":
            alt, first, fact = (f"портрет, {who}" if uk else f"portrait of {who}"), who, self.career(x["drivers"][0], locale) if len(people) == 1 else ""
        elif view == "h":
            alt = f"{who}, {'кокпіт' if uk else 'in the cockpit of'} {car or ('гоночної машини' if uk else 'a racing car')}"
            first, fact = driven, self.finish(x, locale) if x["race"] else self.career(x["drivers"][0], locale)
        elif view == "m" and who and car:
            # a car on show is not being driven: the driver is named as the one it belongs to
            alt, first = (f"{car} на стоянці або виставці" if uk else f"{car} racing car on display"), car
            fact = " ".join(t for t in ((f"{'Пілоти, яких' if len(people) > 1 else 'Пілот, якого'} називає джерело: {who}." if uk else f"Driver{'s' * (len(people) > 1)} named by the source: {who}."), self.model(x, locale)) if t)
        elif view == "m" and who:
            # only the driver is known: the picture still shows a car, not the person
            alt, first = ("Гоночна машина на стоянці або виставці" if uk else "Racing car on display"), ("Гоночна машина на стоянці або виставці" if uk else "Racing car on display")
            fact = f"{'Пілоти, яких' if len(people) > 1 else 'Пілот, якого'} називає джерело: {who}." if uk else f"Driver{'s' * (len(people) > 1)} named by the source: {who}."
        elif view in "ckmw":
            state = {"c": ("на трасі", "on track"), "k": ("у боксах", "in the pits"), "m": ("на стоянці або виставці", "on display"), "w": ("з пошкодженнями", "with damage")}[view][0 if uk else 1]
            alt = f"{(car if x['model'] else (f'гоночна машина {car}' if uk else f'{car} racing car')) if car else ('гоночна машина' if uk else 'racing car')} {state}" + ((f", пілот {who}" if uk else f", driven by {who}") if who else "")
            first, fact = driven, self.finish(x, locale) if who and x["race"] else self.model(x, locale)
            if x.get("crew") and who:
                # an endurance car has two or three drivers; nobody knows who is at the wheel
                alt = f"гоночна машина екіпажу на трасі, у складі {who}" if uk else f"car of a crew on track, one of the drivers: {who}"
                first = f"Машина екіпажу, один із пілотів: {who}" if uk else f"Car of a crew, one of the drivers: {who}"
        elif view == "g":
            alt, first = (f"{who or 'учасники гонок'}, сцена поза трасою" if uk else f"{who or 'racing people'} away from the track"), who or car
            fact = self.career(x["drivers"][0], locale) if len(people) == 1 else self.winner(x, locale) if x["race"] and not people else ""
        elif view == "b":
            alt, first, fact = (f"подіум, {who or place}" if uk else f"podium, {who or place}"), (f"Подіум: {who}" if uk else f"Podium: {who}") if who else ("Подіум" if uk else "Podium"), self.winner(x, locale) if x["race"] else ""
        elif view == "s":
            alt, first, fact = (f"група гоночних машин на трасі, {place}" if uk else f"group of racing cars on track, {place}"), who, self.winner(x, locale) if x["race"] else ""
        elif view in "ta":
            alt = (f"траса {track} {'з повітря' if view == 'a' else 'та її околиці'}" if uk else f"{track} circuit{' from the air' if view == 'a' else ' and its surroundings'}")
            first, fact = (track, self.held(x["circuit"], locale))
            place = self.place({**x, "circuit": None}, locale)
        else:
            raise ValueError(view)
        alt = grey + alt if grey else alt[0].upper() + alt[1:]
        extra = " ".join(t for t in (x["extra"][0 if uk else 1], self.when_made(x, locale)) if t)
        start = f"{first.removesuffix('.')}. {place[0].upper() + place[1:]}" if first and x["race"] else f"{first}, {place}" if first else place[0].upper() + place[1:]
        return alt, " ".join(t for t in (start + ".", extra, fact) if t)


def tobacco_by_season(teams, year):
    if not year:
        return None
    return next((brand for t, a, b, brand in TOBACCO if t in teams and int(a) <= year <= int(b)), None)


def parse_mark(line):
    head = line.split()
    view, flags = head[1][0], set(head[1][1:])
    keys = dict(p.split("=", 1) for p in head[2:])
    if view not in "phckmgbswta" or flags - set("*wvx?+-"):
        raise ValueError(f"unknown mark: {line}")
    return int(head[0]), view, flags, keys


ROLES = {"p": ["portrait", "thumbnail"], "h": ["editorial", "gallery"], "c": ["gallery"], "k": ["editorial", "gallery"], "m": ["gallery"], "g": ["editorial", "gallery"], "b": ["editorial", "gallery"],
         "s": ["editorial", "gallery"], "w": ["editorial"], "t": ["gallery"], "a": ["gallery"]}


def pick(line, record, archive, writer, people):
    """A complete pick for finalize.py, or ValueError with the reason."""
    _, view, flags, keys = parse_mark(line)
    x = archive.link(record, people)
    subject = record["subject"]
    if subject["type"] == "driver" and subject["id"] not in x["drivers"] and (view in "phgb" or keys.get("c") == "-" and not x["drivers"]):
        x["drivers"].insert(0, subject["id"])
    if subject["type"] == "constructor" and not x["teams"]:
        x["teams"] = [subject["id"]]
    if subject["type"] == "circuit":
        x["circuit"] = subject["id"]
    listed = lambda key: [] if keys[key] == "-" else keys[key].split(",")
    if "d" in keys:
        x["drivers"] = listed("d")
    if "c" in keys:
        x["teams"], x["model"] = listed("c"), None
    if "car" in keys:
        x["model"] = None if keys["car"] == "-" else keys["car"].replace("_", " ")
        x["teams"] = [archive.chassis[x["model"]]["constructorId"]] if x["model"] else x["teams"]
    if "k" in keys:
        x["circuit"] = keys["k"]
    if "r" in keys:
        x["race"] = None if keys["r"] == "-" else keys["r"]
    if "y" in keys:
        x["year"] = int(keys["y"]) if keys["y"] != "-" else None
    titled = re.search(r"(?<![\d-])(19[0-9]\d|20[0-2]\d)(?!\d)", record["title"])
    if "y" not in keys and not x["race"] and view != "m" and titled and record["year"] and int(titled[0]) < record["year"] - 1 and x["year"] == record["year"] and not any(p.search(record["title"] + record["description"]) for p, _, _ in EVENTS):
        # an old picture scanned and dated on the day of the upload
        x["year"] = int(titled[0])
    if len(x["drivers"]) > 1:
        x["model"] = None
    if view == "m" and "r" not in keys:
        # the race named by the source is the one the car took part in, not the day of the picture
        x["race"] = None
        x["year"] = int(keys["y"]) if keys.get("y", "-") != "-" else record["year"]
    if view in "pg":
        x["teams"], x["model"] = [], None
    if x["race"] and x["model"] and "r" not in keys and archive.model_years[x["model"]] and archive.races[x["race"]]["year"] > max(archive.model_years[x["model"]]) + 1:
        # an old car shown on the weekend of a later race
        x["race"], x["drivers"] = None, x["drivers"] if view in "phg" else []
    if x["race"]:
        r = archive.races[x["race"]]
        x["year"], x["circuit"] = r["year"], r["circuitId"]
        here = archive.present[x["race"]]
        # a guest of the weekend or a car on show is no participant: the picture loses the race link, not the facts
        x["drivers"] = [d for d in x["drivers"] if d in here[0]] or ([] if view not in "phg" else x["drivers"])
        x["teams"] = [t for t in x["teams"] if t in here[1]]
        if not x["teams"]:
            x["model"] = None
        if any(d not in here[0] for d in x["drivers"]):
            x["race"] = None
        row = archive.result(x["race"], x["drivers"][0]) if x["race"] and len(x["drivers"]) == 1 and not x["teams"] and view in "hckw" else None
        if row:
            x["teams"] = [row["constructorId"]]
    gone = [int(archive.drivers[d]["dateOfDeath"][:4]) for d in x["drivers"] if archive.drivers[d]["dateOfDeath"]]
    if gone and x["year"] and x["year"] > min(gone) and view in "phgbk" and not x["race"]:
        # the source states the day of the upload, not of the picture
        x["year"] = None
    last = [max(archive.started[d] or archive.active[d] or {9999}) for d in x["drivers"]]
    if view in "chskw" and not x["race"] and "y" not in keys and last and x["year"] and x["year"] > max(last) + 1 and not any(p.search(" ".join([record["title"], record["description"], *record["categories"]])) for p, _, _ in EVENTS):
        # racing pictures of retired drivers with a recent day are scans; the year stays open until somebody states it
        x["year"] = None
    x["date"] = None
    exact = re.search(r"\b((?:19|20)\d\d)-(\d\d)-(\d\d)\b", record["taken"]) or re.search(r"\b((?:19|20)\d\d)-(\d\d)-(\d\d)\b", record["title"])
    if exact and int(exact[1]) == x["year"] and "00" not in exact.groups()[1:]:
        from datetime import date
        try:
            day = date(*map(int, exact.groups()))
            near = not x["race"] or -6 <= (day - date.fromisoformat(archive.races[x["race"]]["date"])).days <= 1
            x["date"] = exact[0] if near else None
        except ValueError:
            pass
    if x["date"] and x["date"].endswith("-01-01") and not x["race"]:
        # the first of January is how sources write a year
        x["date"] = None
    x["type"] = picture_type(view, x["year"], x["race"], x["drivers"], x["model"], x["teams"], archive, keys.get("replica") == "1", keys.get("run") == "1")
    source = " | ".join([record["title"], record["description"], *record["categories"]])
    x["event"] = next(((uk, en) for p, uk, en in EVENTS if p.search(source)), None) if not x["race"] else None
    clean = lambda key: keys.get(key, "").replace("_", " ")
    x |= {"view": view, "crew": keys.get("crew") == "1", "grey": record.get("colour", 99) < 6, "extra": (clean("uk"), clean("en"))}
    if bool(x["extra"][0]) != bool(x["extra"][1]):
        raise ValueError("an extra sentence needs both languages")
    (alt_uk, cap_uk), (alt_en, cap_en) = writer.texts(x, "uk"), writer.texts(x, "en")
    if "s" in keys:
        kind, i = keys["s"].split(":")
        subject = {"type": kind, "id": i}
    elif view in "bs" and x["race"]:
        subject = {"type": "race", "id": x["race"]}
    elif view in "ta":
        subject = {"type": "circuit", "id": x["circuit"]}
    elif subject["type"] == "driver" and subject["id"] not in x["drivers"] or subject["type"] == "constructor" and subject["id"] not in x["teams"] or subject["type"] == "race" and subject["id"] != x["race"]:
        subject = {"type": "driver", "id": x["drivers"][0]} if x["drivers"] else {"type": "constructor", "id": x["teams"][0]} if x["teams"] else {"type": "race", "id": x["race"]}
    if view == "p" and x["drivers"] and subject["type"] == "race":
        # the site shows a race by its own photographs; a face belongs to the page of its driver
        subject = {"type": "driver", "id": x["drivers"][0]}
    fit = "tall" if "v" in flags else "wide" if flags & {"w", "*"} else None
    if fit and not fits("hero", record["width"], record["height"]):
        fit = None
    roles = (["hero"] if "*" in flags and fit else []) + [r for r in ROLES[view]] + (["hero"] if fit and "*" not in flags else [])
    if view == "c" and record.get("ratio", 1.5) < 2:
        roles.append("thumbnail")
    # a small rare picture is used at its own size; it is never enlarged
    roles = [r for r in dict.fromkeys(roles) if fits(r, record["width"], record["height"])] or ["thumbnail"]
    guess = tobacco_by_season(x["teams"], x["year"]) or (tobacco_by_season([t for d in x["drivers"] for r in [archive.result(x["race"], d)] if r for t in [r["constructorId"]]], x["year"]) if x["race"] else None)
    seen = "x" in flags
    brands = f"{guess or 'назву на знімку уточнити'}" if seen else f"можливо {guess}: кольори команди цього сезону" if guess else None
    stamp = fold(" ".join([(archive.drivers[x["drivers"][0]]["name"] if x["drivers"] else ""), x["model"] or (x["teams"][0] if x["teams"] else ""), x["circuit"] or "", str(x["year"] or "")]) or record["title"])
    area = record["width"] * record["height"] / 1e6
    return {"sha1": record["sha1"], "id": re.sub(r"[^a-z0-9]+", "-", stamp).strip("-") + "-" + record["sha1"][:6], "subject": subject, "kind": "portrait" if view == "p" else "photograph", "year": x["year"],
            "links": {"drivers": x["drivers"], "constructors": x["teams"], "circuits": [x["circuit"]] if x["circuit"] else [], "races": [x["race"]] if x["race"] else [], "seasons": [x["year"]] if x["race"] else []},
            "alt": {"uk": alt_uk, "en": alt_en}, "caption": {"uk": cap_uk, "en": cap_en}, "focus": record.get("focus") or [.5, .5], "roles": list(dict.fromkeys(roles)),
            "identity": "unconfirmed" if "?" in flags else "confirmed", "tobacco": bool(brands), **({"brands": brands} if brands else {}), **({"cover": {"fit": fit, "top": "*" in flags and record["width"] >= 2000}} if fit else {}),
            "quality": {"rating": 3 if flags & {"+", "*"} else 1 if "-" in flags else 2, "megapixels": round(area, 1)}, "text": "template", "picture": x["type"],
            "seen": f"Вигляд знімка визначено під час перегляду. Кого й що показано, взято з категорій та опису джерела; факти в підписі з F1DB. Тип: {view}."}
