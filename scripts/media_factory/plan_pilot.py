"""Build the plan of the pilot: which subjects, which Commons categories, which years. Needs survey.json."""
import json,zipfile,sys
sys.path.insert(0,'scripts/media_factory');from common import f1db,fold
Z='/tmp/grid-atlas-f1db/f1db-json-splitted.zip'
D={d['id']:d for d in f1db(Z,'drivers')};C={d['id'] for d in f1db(Z,'constructors')};T={d['id'] for d in f1db(Z,'circuits')}
P={g['id']:g['fullName'] for g in f1db(Z,'grands-prix')};R={f"{r['year']} {P[r['grandPrixId']]}":r for r in f1db(Z,'races')}
plan=[];W=json.load(open('.grid-atlas/media/survey.json'))['drivers']
dr='''nino-farina 1946 1956|juan-manuel-fangio 1948 1960|alberto-ascari 1946 1955|stirling-moss 1950 1965|jose-froilan-gonzalez 1949 1960|mike-hawthorn 1951 1959|jack-brabham 1955 1971|bruce-mclaren 1958 1970|phil-hill 1955 1968|jim-clark 1958 1968|graham-hill 1956 1975|john-surtees 1958 1975|dan-gurney 1958 1972|jo-bonnier 1955 1972|lorenzo-bandini 1960 1967|jochen-rindt 1962 1970|jackie-stewart 1963 1975|jacky-ickx 1966 1985|denny-hulme 1964 1976|chris-amon 1963 1977|pedro-rodriguez 1962 1971|clay-regazzoni 1968 1982|emerson-fittipaldi 1969 1983|ronnie-peterson 1969 1978|francois-cevert 1969 1973|niki-lauda 1970 1990|james-hunt 1972 1982|carlos-reutemann 1971 1983|mario-andretti 1967 1983|jody-scheckter 1971 1982|gilles-villeneuve 1976 1982|alan-jones 1974 1987|nelson-piquet 1977 1993|keke-rosberg 1977 1988|alain-prost 1978 1995|ayrton-senna 1982 1994|nigel-mansell 1979 1996|gerhard-berger 1983 1999|jean-alesi 1988 2002|damon-hill 1991 2000|michael-schumacher 1990 2013|mika-hakkinen 1990 2003|jacques-villeneuve 1995 2007|kimi-raikkonen 2000 2022|fernando-alonso 2000 2026|jenson-button 1999 2018|sebastian-vettel 2006 2023|lewis-hamilton 2006 2026|daniel-ricciardo 2010 2025|max-verstappen 2014 2026|charles-leclerc 2017 2026|lando-norris 2018 2026|maria-teresa-de-filippis 1950 1965|lella-lombardi 1973 1980'''
for l in dr.split('|'):
  i,a,b=l.split();n=D[i]['name'];plan.append(dict(group='driver',subject=dict(type='driver',id=i),categories=[W.get(i,{}).get('category',n)],budget=5,must=fold(n).split()[-1],years=[int(a),int(b)]))
co='''alfa-romeo|Alfa Romeo 158;Alfa Romeo 159;Alfa Romeo 158/159;Alfa Romeo Tipo 159|15[89]
maserati|Maserati 250F|250f
mercedes|Mercedes-Benz W196;Mercedes-Benz W 196|196
lancia|Lancia D50;Lancia-Ferrari D50|d ?50
vanwall|Vanwall;Vanwall VW5|vanwall
cooper|Cooper T51;Cooper T53;Cooper Formula One cars|cooper
ferrari|Ferrari 156 F1;Ferrari 312T;Ferrari 312 T2;Ferrari F2004;Ferrari 312B|ferrari
lotus|Lotus 25;Lotus 49;Lotus 72;Lotus 79|lotus
brm|BRM P57;BRM P261;BRM P160;BRM P48|brm
brabham|Brabham BT24;Brabham BT49;Brabham BT52;Brabham BT46;Brabham Formula One cars|brabham
honda|Honda RA272;Honda RA300;Honda RA271;Honda Formula One cars|honda
eagle|Eagle Mk1;Eagle T1G;Eagle Formula One cars|eagle
matra|Matra MS80;Matra MS10;Matra MS11;Matra MS120|matra
tyrrell|Tyrrell P34;Tyrrell 003;Tyrrell 006;Tyrrell 001|tyrrell
mclaren|McLaren M23;McLaren MP4/4;McLaren M7A;McLaren M19A|mclaren
ligier|Ligier JS11;Ligier JS5;Ligier JS7;Ligier Formula One cars|ligier
renault|Renault RS01;Renault RS10;Renault RE20;Renault RE30;Renault RE40|renault
williams|Williams FW07;Williams FW14B;Williams FW14;Williams FW11;Williams FW08|williams
march|March 701;March 711;March 761;March Formula One cars|march
hesketh|Hesketh 308;Hesketh 308B;Hesketh Racing|hesketh
shadow|Shadow DN5;Shadow DN8;Shadow DN1;Shadow Racing Cars|shadow
toleman|Toleman TG184;Toleman TG183;Toleman|toleman
benetton|Benetton B194;Benetton B195;Benetton B193;Benetton Formula One cars|benetton
jordan|Jordan 191;Jordan 199;Jordan Formula One cars|jordan
minardi|Minardi M189;Minardi PS04B;Minardi Formula One cars;Minardi|minardi
red-bull|Red Bull RB6;Red Bull RB7;Red Bull RB9;Red Bull RB19|rb
brawn|Brawn BGP 001;Brawn GP|b(rawn|gp)'''
for l in co.split('\n'):
  i,q,m=l.split('|',2);assert i in C,i;plan.append(dict(group='constructor',subject=dict(type='constructor',id=i),categories=q.split(';'),budget=4,must=m))
ci='''monza|Autodromo Nazionale Monza;Autodromo Nazionale di Monza|monza
monaco|Circuit de Monaco|monaco
spa-francorchamps|Circuit de Spa-Francorchamps|spa
silverstone|Silverstone Circuit|silverstone
nurburgring|Nürburgring;Nordschleife;Nürburgring Nordschleife|(nurburg|nordschleife)
zandvoort|Circuit Zandvoort;Circuit Park Zandvoort;Aerial photographs of Circuit Park Zandvoort|zandvoort
reims|Circuit de Reims-Gueux;Circuit Reims-Gueux;Reims-Gueux circuit|(reims|gueux)
suzuka|Suzuka Circuit;Suzuka International Racing Course|suzuka
interlagos|Autódromo José Carlos Pace;Interlagos circuit|(interlagos|pace)
montreal|Circuit Gilles Villeneuve;Circuit Gilles-Villeneuve|villeneuve
watkins-glen|Watkins Glen International|watkins
brands-hatch|Brands Hatch;Brands Hatch Circuit|brands
imola|Autodromo Enzo e Dino Ferrari;Autodromo Internazionale Enzo e Dino Ferrari|(imola|ferrari)
hockenheimring|Hockenheimring|hockenheim
avus|AVUS;Avus|avus
rouen|Circuit de Rouen-les-Essarts;Rouen-Les-Essarts|essarts
melbourne|Albert Park Circuit;Melbourne Grand Prix Circuit|albert
marina-bay|Marina Bay Street Circuit|marina bay
kyalami|Kyalami;Kyalami Grand Prix Circuit|kyalami
austin|Circuit of the Americas|americas
montjuic|Montjuïc circuit;Circuit de Montjuïc;Montjuïc Circuit|montjuic'''
for l in ci.split('\n'):
  i,q,m=l.split('|',2);
  if i not in T: print('no circuit',i,[t for t in T if i[:5] in t]);continue
  plan.append(dict(group='circuit',subject=dict(type='circuit',id=i),categories=q.split(';'),budget=4,must=m))
ra='''1950 British|1950 Swiss|1951 German|1951 Italian|1952 Dutch|1953 Dutch|1954 German|1955 Dutch|1955 Italian|1957 German|1958 Dutch|1959 Dutch|1960 Dutch|1961 Dutch|1962 Dutch|1962 German|1963 Dutch|1964 German|1964 Dutch|1965 German|1966 Dutch|1967 Dutch|1967 German|1968 Dutch|1969 German|1969 Dutch|1970 Dutch|1971 Dutch|1971 German|1973 Dutch|1974 Dutch|1975 Dutch|1976 German|1976 Dutch|1978 Dutch|1979 Dutch|1981 Dutch|1982 Dutch|1983 Dutch|1984 Dallas|1985 Dutch|1985 European|1988 Canadian|1989 Belgian|1991 United States|1992 Monaco|1993 British|1995 Canadian|1996 Italian|1998 Belgian|1999 Canadian|2000 United States|2002 Austrian|2005 United States|2008 Canadian|2011 Canadian|2012 Italian|2016 Belgian|2019 German|2021 Abu Dhabi|2023 Las Vegas'''
for l in ra.split('|'):
  k=l+' Grand Prix'
  if k not in R: print('no race',k);continue
  plan.append(dict(group='race',subject=dict(type='race',id=str(R[k]['id'])),label=k,categories=[k],budget=2))
from common import api
names=sorted({c for r in plan for c in r['categories']});ok={}
for i in range(0,len(names),50):
  d=api(action='query',prop='categoryinfo',titles='|'.join('Category:'+n for n in names[i:i+50]),redirects=1)['query']
  ok.update({p['title'][9:]:p['categoryinfo']['size'] for p in d['pages'] if p.get('categoryinfo',{}).get('size')})
for r in plan:
  r['categories']=[c for c in r['categories'] if c in ok];r['budget']=max(r['budget'],len(r['categories'])+2 if r['group'] in('constructor','circuit') else 0)
  if not r['categories']: print('no category',r['group'],r['subject']['id'],r.get('label',''))
plan=[r for r in plan if r['categories']]
json.dump(plan,open('.grid-atlas/media/plan.json','w'),ensure_ascii=False,indent=1);print(len(plan))
