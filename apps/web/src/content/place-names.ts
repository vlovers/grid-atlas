/** Ukrainian forms as the published archive articles write them; without one the source name stays. */
type Locale = 'uk' | 'en';
const circuits: Record<string, string> = {
  avus: 'АФУС', adelaide: 'Аделаїда', 'ain-diab': 'Айн-Діаб', aintree: 'Ейнтрі', melbourne: 'Альберт-Парк', portimao: 'Портіман', anderstorp: 'Андерсторп', imola: 'Імола', mugello: 'Муджелло', monza: 'Монца',
  'mexico-city': 'Мехіко', jacarepagua: 'Жакарепагуа', interlagos: 'Інтерлагос', 'buenos-aires': 'Буенос-Айрес', estoril: 'Ешторіл', bahrain: 'Бахрейн', baku: 'Баку', 'brands-hatch': 'Брендс-Гетч', buddh: 'Будд',
  mosport: 'Моспорт', 'clermont-ferrand': 'Шарад', bremgarten: 'Бремгартен', montreal: 'Монреаль', 'mont-tremblant': 'Мон-Трамблан', 'paul-ricard': 'Поль Рікар', zandvoort: 'Зандворт', zolder: 'Зольдер', catalunya: 'Каталунья',
  monaco: 'Монако', 'magny-cours': 'Маньї-Кур', 'spa-francorchamps': 'Спа-Франкоршам', austin: 'Остін', jerez: 'Херес', jarama: 'Харама', monsanto: 'Монсанту', montjuic: 'Монжуїк', detroit: 'Детройт', dijon: 'Діжон-Пренуа',
  donington: 'Донінгтон-Парк', dallas: 'Даллас', fuji: 'Фудзі', hockenheimring: 'Гоккенгайм', hungaroring: 'Хунгароринг', indianapolis: 'Індіанаполіс', jeddah: 'Джидда', yeongam: 'Йонам', kyalami: 'К’ялами', 'las-vegas': 'Лас-Вегас',
  'long-beach': 'Лонг-Біч', lusail: 'Лусаїл', 'marina-bay': 'Марина-Бей', miami: 'Маямі', nivelles: 'Нівель', nurburgring: 'Нюрбургринг', aida: 'Аїда', pedralbes: 'Педральбес', pescara: 'Пескара', phoenix: 'Фінікс',
  'east-london': 'Іст-Лондон', spielberg: 'Шпільберг', reims: 'Реймс', riverside: 'Ріверсайд', rouen: 'Руан', sebring: 'Себринг', sepang: 'Сепанг', shanghai: 'Шанхай', silverstone: 'Сільверстоун', sirius: 'Сочі', suzuka: 'Судзука',
  istanbul: 'Стамбул', valencia: 'Валенсія', 'watkins-glen': 'Воткінс-Глен', 'yas-marina': 'Яс-Марина', zeltweg: 'Цельтвег', bugatti: 'Ле-Ман, Бугатті', porto: 'Боавішта', madring: 'Мадрид',
};
/** Short names a reader knows; F1DB uses the person a circuit is named after. */
const english: Record<string, string> = { imola: 'Imola', interlagos: 'Interlagos', jacarepagua: 'Jacarepaguá', 'mexico-city': 'Mexico City', 'buenos-aires': 'Buenos Aires', montreal: 'Montreal', austin: 'Austin', 'clermont-ferrand': 'Charade', dallas: 'Dallas', 'east-london': 'East London', yeongam: 'Yeongam', portimao: 'Portimão', sirius: 'Sochi' };
export const circuitName = (row: { external_id?: string | null; common_name?: string | null; name: string }, locale: Locale) =>
  (row.external_id && (locale === 'uk' ? circuits : english)[row.external_id]) || (locale === 'uk' && row.external_id && english[row.external_id]) || row.common_name || row.name;
/** A layout id is the circuit id and a number: `spa-francorchamps-4`. */
export const circuitIdOfLayout = (layout: string | null | undefined) => layout?.replace(/-\d+$/, '') ?? null;

const countries: Record<string, string> = {
  Argentina: 'Аргентина', Australia: 'Австралія', Austria: 'Австрія', Azerbaijan: 'Азербайджан', Bahrain: 'Бахрейн', Belgium: 'Бельгія', Brazil: 'Бразилія', Bulgaria: 'Болгарія', Canada: 'Канада', Chile: 'Чилі', China: 'Китай', Colombia: 'Колумбія', Czechia: 'Чехія',
  Denmark: 'Данія', Estonia: 'Естонія', Finland: 'Фінляндія', France: 'Франція', Germany: 'Німеччина', 'Hong Kong': 'Гонконг', Hungary: 'Угорщина', India: 'Індія', Indonesia: 'Індонезія', Ireland: 'Ірландія', Israel: 'Ізраїль', Italy: 'Італія', Japan: 'Японія', Liechtenstein: 'Ліхтенштейн',
  Malaysia: 'Малайзія', Mexico: 'Мексика', Monaco: 'Монако', Morocco: 'Марокко', Netherlands: 'Нідерланди', 'New Zealand': 'Нова Зеландія', Poland: 'Польща', Portugal: 'Португалія', Qatar: 'Катар', Russia: 'Росія', 'Saudi Arabia': 'Саудівська Аравія', Singapore: 'Сінгапур',
  'South Africa': 'Південна Африка', 'South Korea': 'Південна Корея', Spain: 'Іспанія', Sweden: 'Швеція', Switzerland: 'Швейцарія', Thailand: 'Таїланд', Turkey: 'Туреччина', 'United Arab Emirates': 'ОАЕ', 'United Kingdom': 'Велика Британія', 'United States of America': 'США', Uruguay: 'Уругвай', Venezuela: 'Венесуела', Zimbabwe: 'Зімбабве',
};
export const countryList = Object.keys(countries);
export const countryName = (name: string | null | undefined, locale: Locale) => !name ? null : locale === 'uk' ? countries[name] ?? name : name === 'United States of America' ? 'United States' : name;

const reasons: Record<string, string> = {
  Engine: 'двигун', Collision: 'зіткнення', Accident: 'аварія', Gearbox: 'коробка передач', 'Spun off': 'виліт', 'Spun Off': 'виліт', Spin: 'розворот', Suspension: 'підвіска', Electrical: 'електрика', Transmission: 'трансмісія', Brakes: 'гальма', Clutch: 'зчеплення', 'Collision damage': 'пошкодження після зіткнення',
  Hydraulics: 'гідравліка', 'Fuel system': 'паливна система', Turbo: 'турбіна', Turbocharger: 'турбіна', Overheating: 'перегрів', Ignition: 'запалювання', 'Oil leak': 'витік мастила', Throttle: 'дросель', 'Out of fuel': 'скінчилося пальне', Halfshaft: 'піввісь', 'Oil pressure': 'тиск мастила', Wheel: 'колесо', 'Fuel pump': 'паливний насос',
  Withdrew: 'знявся з гонки', Differential: 'диференціал', Handling: 'керованість', Tyre: 'шина', 'Fuel leak': 'витік пального', Puncture: 'прокол', Steering: 'кермо', Radiator: 'радіатор', 'Wheel bearing': 'підшипник колеса', 'Power unit': 'силова установка', 'Water leak': 'витік води', Driveshaft: 'піввісь', 'Fuel pressure': 'тиск пального',
  Exhaust: 'вихлоп', Alternator: 'генератор', Injection: 'впорскування', 'Fuel injection': 'впорскування', Physical: 'самопочуття пілота', Chassis: 'шасі', Injury: 'травма', 'Accident in practice': 'аварія на тренуванні', 'Technical infringements': 'технічні порушення', Magneto: 'магнето', Battery: 'акумулятор', Axle: 'вісь', 'Push start': 'старт із поштовху',
  Fire: 'пожежа', 'Car underweight': 'замала вага боліда', 'Fatal accident': 'смертельна аварія', 'Fatal collision': 'смертельне зіткнення', 'Power loss': 'втрата потужності', Mechanical: 'механіка', 'Oil pump': 'масляний насос', Distributor: 'розподільник запалювання', 'Oil pipe': 'маслопровід', 'Accident damage': 'пошкодження після аварії', Vibrations: 'вібрації',
  'Broken wing': 'зламане антикрило', 'Rear wing': 'заднє антикрило', 'Front wing': 'переднє антикрило', Unwell: 'нездужання', Illness: 'хвороба', Retirement: 'схід', 'Water pressure': 'тиск води', 'Wheel nut': 'гайка колеса', 'Water pump': 'водяний насос', 'Loose wheel': 'незакріплене колесо', Fuel: 'пальне',
};
/** A reason without a checked Ukrainian form is shown as the source writes it. */
export const retirementReason = (reason: string | null, locale: Locale) => !reason ? null : locale === 'uk' ? reasons[reason] ?? reason : reason;
