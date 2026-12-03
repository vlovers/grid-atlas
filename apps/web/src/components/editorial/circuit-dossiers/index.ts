// Generated list of the bundled circuit dossiers (one JSON file per circuit).
import d_adelaide from './adelaide.json' with { type: 'json' };
import d_aida from './aida.json' with { type: 'json' };
import d_ain_diab from './ain-diab.json' with { type: 'json' };
import d_aintree from './aintree.json' with { type: 'json' };
import d_anderstorp from './anderstorp.json' with { type: 'json' };
import d_austin from './austin.json' with { type: 'json' };
import d_avus from './avus.json' with { type: 'json' };
import d_bahrain from './bahrain.json' with { type: 'json' };
import d_baku from './baku.json' with { type: 'json' };
import d_brands_hatch from './brands-hatch.json' with { type: 'json' };
import d_bremgarten from './bremgarten.json' with { type: 'json' };
import d_buddh from './buddh.json' with { type: 'json' };
import d_buenos_aires from './buenos-aires.json' with { type: 'json' };
import d_bugatti from './bugatti.json' with { type: 'json' };
import d_caesars_palace from './caesars-palace.json' with { type: 'json' };
import d_catalunya from './catalunya.json' with { type: 'json' };
import d_clermont_ferrand from './clermont-ferrand.json' with { type: 'json' };
import d_dallas from './dallas.json' with { type: 'json' };
import d_detroit from './detroit.json' with { type: 'json' };
import d_dijon from './dijon.json' with { type: 'json' };
import d_donington from './donington.json' with { type: 'json' };
import d_east_london from './east-london.json' with { type: 'json' };
import d_estoril from './estoril.json' with { type: 'json' };
import d_fuji from './fuji.json' with { type: 'json' };
import d_hockenheimring from './hockenheimring.json' with { type: 'json' };
import d_hungaroring from './hungaroring.json' with { type: 'json' };
import d_imola from './imola.json' with { type: 'json' };
import d_indianapolis from './indianapolis.json' with { type: 'json' };
import d_interlagos from './interlagos.json' with { type: 'json' };
import d_istanbul from './istanbul.json' with { type: 'json' };
import d_jacarepagua from './jacarepagua.json' with { type: 'json' };
import d_jarama from './jarama.json' with { type: 'json' };
import d_jeddah from './jeddah.json' with { type: 'json' };
import d_jerez from './jerez.json' with { type: 'json' };
import d_kyalami from './kyalami.json' with { type: 'json' };
import d_las_vegas from './las-vegas.json' with { type: 'json' };
import d_long_beach from './long-beach.json' with { type: 'json' };
import d_lusail from './lusail.json' with { type: 'json' };
import d_madring from './madring.json' with { type: 'json' };
import d_magny_cours from './magny-cours.json' with { type: 'json' };
import d_marina_bay from './marina-bay.json' with { type: 'json' };
import d_melbourne from './melbourne.json' with { type: 'json' };
import d_mexico_city from './mexico-city.json' with { type: 'json' };
import d_miami from './miami.json' with { type: 'json' };
import d_monaco from './monaco.json' with { type: 'json' };
import d_monsanto from './monsanto.json' with { type: 'json' };
import d_mont_tremblant from './mont-tremblant.json' with { type: 'json' };
import d_montjuic from './montjuic.json' with { type: 'json' };
import d_montreal from './montreal.json' with { type: 'json' };
import d_monza from './monza.json' with { type: 'json' };
import d_mosport from './mosport.json' with { type: 'json' };
import d_mugello from './mugello.json' with { type: 'json' };
import d_nivelles from './nivelles.json' with { type: 'json' };
import d_nurburgring from './nurburgring.json' with { type: 'json' };
import d_paul_ricard from './paul-ricard.json' with { type: 'json' };
import d_pedralbes from './pedralbes.json' with { type: 'json' };
import d_pescara from './pescara.json' with { type: 'json' };
import d_phoenix from './phoenix.json' with { type: 'json' };
import d_portimao from './portimao.json' with { type: 'json' };
import d_porto from './porto.json' with { type: 'json' };
import d_reims from './reims.json' with { type: 'json' };
import d_riverside from './riverside.json' with { type: 'json' };
import d_rouen from './rouen.json' with { type: 'json' };
import d_sebring from './sebring.json' with { type: 'json' };
import d_sepang from './sepang.json' with { type: 'json' };
import d_shanghai from './shanghai.json' with { type: 'json' };
import d_silverstone from './silverstone.json' with { type: 'json' };
import d_sirius from './sirius.json' with { type: 'json' };
import d_spa_francorchamps from './spa-francorchamps.json' with { type: 'json' };
import d_spielberg from './spielberg.json' with { type: 'json' };
import d_suzuka from './suzuka.json' with { type: 'json' };
import d_valencia from './valencia.json' with { type: 'json' };
import d_watkins_glen from './watkins-glen.json' with { type: 'json' };
import d_yas_marina from './yas-marina.json' with { type: 'json' };
import d_yeongam from './yeongam.json' with { type: 'json' };
import d_zandvoort from './zandvoort.json' with { type: 'json' };
import d_zeltweg from './zeltweg.json' with { type: 'json' };
import d_zolder from './zolder.json' with { type: 'json' };

export type DossierText = { en: string; uk: string };
export type DossierSource = { url: string; publisher: string; locator: string };
export type DossierSection = { id: string; kind: string; year: number | null; title: DossierText; text: DossierText; sources: DossierSource[] };
export type DossierLayoutChange = { layout_id: string; seasons: string; length_km: number | null; turns: number | null; change: DossierText; sources: DossierSource[] };
export type CircuitDossier = { circuit_id: string; sections: DossierSection[]; layout_timeline: DossierLayoutChange[] };

export const circuitDossiers: Record<string, CircuitDossier> = {
  'adelaide': d_adelaide as unknown as CircuitDossier,
  'aida': d_aida as unknown as CircuitDossier,
  'ain-diab': d_ain_diab as unknown as CircuitDossier,
  'aintree': d_aintree as unknown as CircuitDossier,
  'anderstorp': d_anderstorp as unknown as CircuitDossier,
  'austin': d_austin as unknown as CircuitDossier,
  'avus': d_avus as unknown as CircuitDossier,
  'bahrain': d_bahrain as unknown as CircuitDossier,
  'baku': d_baku as unknown as CircuitDossier,
  'brands-hatch': d_brands_hatch as unknown as CircuitDossier,
  'bremgarten': d_bremgarten as unknown as CircuitDossier,
  'buddh': d_buddh as unknown as CircuitDossier,
  'buenos-aires': d_buenos_aires as unknown as CircuitDossier,
  'bugatti': d_bugatti as unknown as CircuitDossier,
  'caesars-palace': d_caesars_palace as unknown as CircuitDossier,
  'catalunya': d_catalunya as unknown as CircuitDossier,
  'clermont-ferrand': d_clermont_ferrand as unknown as CircuitDossier,
  'dallas': d_dallas as unknown as CircuitDossier,
  'detroit': d_detroit as unknown as CircuitDossier,
  'dijon': d_dijon as unknown as CircuitDossier,
  'donington': d_donington as unknown as CircuitDossier,
  'east-london': d_east_london as unknown as CircuitDossier,
  'estoril': d_estoril as unknown as CircuitDossier,
  'fuji': d_fuji as unknown as CircuitDossier,
  'hockenheimring': d_hockenheimring as unknown as CircuitDossier,
  'hungaroring': d_hungaroring as unknown as CircuitDossier,
  'imola': d_imola as unknown as CircuitDossier,
  'indianapolis': d_indianapolis as unknown as CircuitDossier,
  'interlagos': d_interlagos as unknown as CircuitDossier,
  'istanbul': d_istanbul as unknown as CircuitDossier,
  'jacarepagua': d_jacarepagua as unknown as CircuitDossier,
  'jarama': d_jarama as unknown as CircuitDossier,
  'jeddah': d_jeddah as unknown as CircuitDossier,
  'jerez': d_jerez as unknown as CircuitDossier,
  'kyalami': d_kyalami as unknown as CircuitDossier,
  'las-vegas': d_las_vegas as unknown as CircuitDossier,
  'long-beach': d_long_beach as unknown as CircuitDossier,
  'lusail': d_lusail as unknown as CircuitDossier,
  'madring': d_madring as unknown as CircuitDossier,
  'magny-cours': d_magny_cours as unknown as CircuitDossier,
  'marina-bay': d_marina_bay as unknown as CircuitDossier,
  'melbourne': d_melbourne as unknown as CircuitDossier,
  'mexico-city': d_mexico_city as unknown as CircuitDossier,
  'miami': d_miami as unknown as CircuitDossier,
  'monaco': d_monaco as unknown as CircuitDossier,
  'monsanto': d_monsanto as unknown as CircuitDossier,
  'mont-tremblant': d_mont_tremblant as unknown as CircuitDossier,
  'montjuic': d_montjuic as unknown as CircuitDossier,
  'montreal': d_montreal as unknown as CircuitDossier,
  'monza': d_monza as unknown as CircuitDossier,
  'mosport': d_mosport as unknown as CircuitDossier,
  'mugello': d_mugello as unknown as CircuitDossier,
  'nivelles': d_nivelles as unknown as CircuitDossier,
  'nurburgring': d_nurburgring as unknown as CircuitDossier,
  'paul-ricard': d_paul_ricard as unknown as CircuitDossier,
  'pedralbes': d_pedralbes as unknown as CircuitDossier,
  'pescara': d_pescara as unknown as CircuitDossier,
  'phoenix': d_phoenix as unknown as CircuitDossier,
  'portimao': d_portimao as unknown as CircuitDossier,
  'porto': d_porto as unknown as CircuitDossier,
  'reims': d_reims as unknown as CircuitDossier,
  'riverside': d_riverside as unknown as CircuitDossier,
  'rouen': d_rouen as unknown as CircuitDossier,
  'sebring': d_sebring as unknown as CircuitDossier,
  'sepang': d_sepang as unknown as CircuitDossier,
  'shanghai': d_shanghai as unknown as CircuitDossier,
  'silverstone': d_silverstone as unknown as CircuitDossier,
  'sirius': d_sirius as unknown as CircuitDossier,
  'spa-francorchamps': d_spa_francorchamps as unknown as CircuitDossier,
  'spielberg': d_spielberg as unknown as CircuitDossier,
  'suzuka': d_suzuka as unknown as CircuitDossier,
  'valencia': d_valencia as unknown as CircuitDossier,
  'watkins-glen': d_watkins_glen as unknown as CircuitDossier,
  'yas-marina': d_yas_marina as unknown as CircuitDossier,
  'yeongam': d_yeongam as unknown as CircuitDossier,
  'zandvoort': d_zandvoort as unknown as CircuitDossier,
  'zeltweg': d_zeltweg as unknown as CircuitDossier,
  'zolder': d_zolder as unknown as CircuitDossier,
};
