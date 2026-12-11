/**
 * Curated Lebanon location overrides & Beirut/urban student neighborhoods.
 * - Preserves all 27 legacy `area:<slug>` IDs/canonical_area keys and 18 `city:<slug>` IDs.
 * - Maps COD-AB governorates & districts to natural Lebanese English display names while
 *   keeping exact COD-AB raw names as search aliases.
 */

export const GOVERNORATE_DISPLAY = {
  LB1: { slug: "beirut", nameEn: "Beirut", nameAr: "بيروت", aliases: ["Beyrouth", "Bayrut"] },
  LB2: { slug: "bekaa", nameEn: "Bekaa", nameAr: "البقاع", aliases: ["Beqaa", "El Bekaa", "Al Biqa"] },
  LB3: { slug: "mount-lebanon", nameEn: "Mount Lebanon", nameAr: "جبل لبنان", aliases: ["Jabal Lubnan", "Mont-Liban"] },
  LB4: { slug: "nabatieh", nameEn: "Nabatieh", nameAr: "النبطية", aliases: ["El Nabatieh", "Nabatiyeh", "An Nabatiyah"] },
  LB5: { slug: "north", nameEn: "North", nameAr: "الشمال", aliases: ["North Lebanon", "Ash Shamal", "Liban-Nord"] },
  LB6: { slug: "south", nameEn: "South", nameAr: "الجنوب", aliases: ["South Lebanon", "Al Janub", "Liban-Sud"] },
  LB7: { slug: "akkar", nameEn: "Akkar", nameAr: "عكار", aliases: ["Aakkar"] },
  LB8: { slug: "baalbek-hermel", nameEn: "Baalbek-Hermel", nameAr: "بعلبك - الهرمل", aliases: ["Baalbek-El Hermel", "Baalbek El Hermel"] },
};

export const DISTRICT_DISPLAY = {
  LB11: { slug: "beirut", nameEn: "Beirut", nameAr: "بيروت", aliases: ["Beyrouth"] },
  LB21: { slug: "baalbek", nameEn: "Baalbek", nameAr: "بعلبك", aliases: ["Baalbeck"] },
  LB22: { slug: "hermel", nameEn: "Hermel", nameAr: "الهرمل", aliases: ["El Hermel", "Al Hirmil"] },
  LB23: { slug: "rashaya", nameEn: "Rashaya", nameAr: "راشيا", aliases: ["Rachaya", "Racheya"] },
  LB24: { slug: "west-bekaa", nameEn: "West Bekaa", nameAr: "البقاع الغربي", aliases: ["West Beqaa", "Beqaa Ouest"] },
  LB25: { slug: "zahle", nameEn: "Zahle", nameAr: "زحلة", aliases: ["Zahleh", "Zahlé"] },
  LB31: { slug: "aley", nameEn: "Aley", nameAr: "عاليه", aliases: ["Aaley"] },
  LB32: { slug: "baabda", nameEn: "Baabda", nameAr: "بعبدا", aliases: ["Baabdah"] },
  LB33: { slug: "chouf", nameEn: "Chouf", nameAr: "الشوف", aliases: ["Shouf", "El Chouf", "Ash Shuf"] },
  LB34: { slug: "jbeil", nameEn: "Jbeil", nameAr: "جبيل", aliases: ["Byblos", "Jbayl", "Jubayl"] },
  LB35: { slug: "keserwan", nameEn: "Keserwan", nameAr: "كسروان", aliases: ["Kesrwane", "Kesrouan", "Kisrawan"] },
  LB36: { slug: "matn", nameEn: "Matn", nameAr: "المتن", aliases: ["El Meten", "Metn", "El Matn", "Al Matn"] },
  LB41: { slug: "bint-jbeil", nameEn: "Bint Jbeil", nameAr: "بنت جبيل", aliases: ["Bent Jbeil", "Bint Jubayl"] },
  LB42: { slug: "hasbaya", nameEn: "Hasbaya", nameAr: "حاصبيا", aliases: ["Hasbaiya"] },
  LB43: { slug: "marjayoun", nameEn: "Marjayoun", nameAr: "مرجعيون", aliases: ["Marjaayoun", "Marjeyoun"] },
  LB44: { slug: "nabatieh", nameEn: "Nabatieh", nameAr: "النبطية", aliases: ["El Nabatieh", "Nabatiyeh"] },
  LB51: { slug: "akkar", nameEn: "Akkar", nameAr: "عكار", aliases: ["Aakkar"] },
  LB52: { slug: "batroun", nameEn: "Batroun", nameAr: "البترون", aliases: ["El Batroun", "Al Batrun"] },
  LB53: { slug: "bcharre", nameEn: "Bcharre", nameAr: "بشري", aliases: ["Bsharri", "Bcharreh", "Bcharré"] },
  LB54: { slug: "koura", nameEn: "Koura", nameAr: "الكورة", aliases: ["El Koura", "Al Koura", "Al Kurah"] },
  LB55: { slug: "miniyeh-danniyeh", nameEn: "Miniyeh-Danniyeh", nameAr: "المنية الضنية", aliases: ["El Minieh-Dennie", "Minieh-Dennie", "Minyeh"] },
  LB56: { slug: "tripoli", nameEn: "Tripoli", nameAr: "طرابلس", aliases: ["Trablous", "Tarabulus"] },
  LB57: { slug: "zgharta", nameEn: "Zgharta", nameAr: "زغرتا", aliases: ["Zghorta"] },
  LB61: { slug: "saida", nameEn: "Sidon", nameAr: "صيدا", aliases: ["Saida", "Sayda"] },
  LB62: { slug: "jezzine", nameEn: "Jezzine", nameAr: "جزين", aliases: ["Jezzin", "Jizzin"] },
  LB63: { slug: "tyre", nameEn: "Tyre", nameAr: "صور", aliases: ["Sour", "Sur"] },
};

/**
 * Legacy 18 city:<slug> rows → COD-AB district pcode (so every legacy city row stays intact
 * and gets linked to its governorate + district hierarchy).
 */
export const LEGACY_CITY_TO_DISTRICT_PCODE = {
  "city:beirut": "LB11",
  "city:furn-el-chebbak": "LB32",
  "city:broummana": "LB36",
  "city:dbayeh": "LB36",
  "city:antelias": "LB36",
  "city:fanar": "LB36",
  "city:dekwaneh": "LB36",
  "city:jounieh": "LB35",
  "city:zouk-mosbeh": "LB35",
  "city:byblos": "LB34",
  "city:aley": "LB31",
  "city:bhamdoun": "LB31",
  "city:tripoli": "LB56",
  "city:saida": "LB61",
  "city:tyre": "LB63",
  "city:nabatieh": "LB44",
  "city:zahle": "LB25",
  "city:baalbek": "LB21",
};

/**
 * COD-AB ADM3 pcodes that map 1-to-1 onto an existing legacy `area:<slug>` row.
 * Updating the existing row in place keeps its ID and canonical_area untouched while
 * attaching the real COD-AB boundary polygon, pcode, and aliases without duplicates.
 */
export const CODAB_PCODE_TO_LEGACY_AREA = {
  "10650": "area:achrafieh",
  "10150": "area:ras-beirut",
  "21133": "area:furn-el-chebbak",
  "22611": "area:broummana",
  "22375": "area:dbayeh",
  "22311": "area:antelias",
  "22419": "area:fanar",
  "22262": "area:dekwaneh",
  "25126": "area:zouk-mosbeh",
  "26111": "area:byblos",
  "24311": "area:aley",
  "53111": "area:baalbek",
  "62111": "area:tyre",
};

/**
 * Legacy areas that span multiple COD-AB cadasters (we union their cadaster boundaries onto
 * the legacy `area:<slug>` row so ST_Covers detects pins across the whole town, while
 * keeping the sub-cadasters searchable too).
 */
export const LEGACY_AREA_DISTRICT_AND_PCODES = {
  "area:jounieh": { districtPcode: "LB35", pcodes: ["25111", "25121", "25131", "25136"] },
  "area:bhamdoun": { districtPcode: "LB31", pcodes: ["24411", "24414"] },
  "area:tripoli": { districtPcode: "LB56", pcodes: ["31111", "31116", "31121", "31126", "31131", "31136", "31141", "31146", "31151", "31156", "31161", "31166"] },
  "area:saida": { districtPcode: "LB61", pcodes: ["61111", "61115", "61119"] },
  "area:nabatieh": { districtPcode: "LB44", pcodes: ["71111", "71113"] },
  "area:zahle": { districtPcode: "LB25", pcodes: ["51111", "51113", "51117", "51121", "51125", "51129", "51133"] },
};

/**
 * Legacy urban sub-neighborhoods (not standalone COD-AB cadasters): keep their exact
 * `area:<slug>` ID and canonical_area, and link them to their district/governorate.
 */
export const LEGACY_URBAN_NEIGHBORHOOD_META = {
  "area:hamra": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:mar-mikhael": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:gemmayzeh": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:verdun": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:jnah": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:badaro": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:tariq-el-jdide": { districtPcode: "LB11", parentCityId: "city:beirut" },
  "area:kaslik": { districtPcode: "LB35", parentCityId: "city:jounieh" },
};

/**
 * Friendly English display overrides for COD-AB ADM3 localities that have typos or
 * uncommon French spellings; the original COD-AB name is always preserved as an alias.
 */
export const CODAB_ADM3_DISPLAY_OVERRIDES = {
  "10110": { nameEn: "Ain El Mreisseh", nameAr: "عين المريسة", aliases: ["Ain el-Mreisseh", "Ayn El Mrayseh", "Ain Mreisseh", "Aïn el-Mraïsse", "Ain Al Mraiseh", "Ain Al-Mreissé"] },
  "10210": { nameEn: "Moussaitbeh", nameAr: "المصيطبة", aliases: ["Moussaytbeh", "Msaytbeh", "Mousseitbeh"] },
  "10250": { nameEn: "Minet El Hosn", nameAr: "ميناء الحصن", aliases: ["Minet el-Hosn", "Mina El Hosn"] },
  "10310": { nameEn: "Mazraa", nameAr: "المزرعة", aliases: ["Al Mazraa", "El Mazraa"] },
  "10350": { nameEn: "Bachoura", nameAr: "الباشورة", aliases: ["Bashoura", "Al Bachoura"] },
  "10410": { nameEn: "Zokak El Blat", nameAr: "زقاق البلاط", aliases: ["Zoukak el-Blatt", "Zuqaq El Blat", "Zkak El Blat"] },
  "10450": { nameEn: "Marfaa", nameAr: "المرفأ", aliases: ["Downtown Beirut", "Port of Beirut", "Al Marfaa"] },
  "10510": { nameEn: "Saifi", nameAr: "الصيفي", aliases: ["Saifeh", "Saifi Village"] },
  "10550": { nameEn: "Rmeil", nameAr: "الرميل", aliases: ["Remeil", "Rmayl"] },
  "10610": { nameEn: "Medawar", nameAr: "المدور", aliases: ["Al Medawar", "Mudawwar"] },
  "10999": { nameEn: "Beirut Central District", nameAr: "وسط بيروت", aliases: ["Downtown", "BCD", "Solidere", "Wast Beirut"] },
  "21219": { nameEn: "Hadath", nameAr: "الحدث", aliases: ["Hadath Beyrouth", "Hadat", "Al Hadath"] },
  "22155": { nameEn: "Sin El Fil", nameAr: "سن الفيل", aliases: ["Sinn El-Fil", "Sin El-Fil"] },
  "22327": { nameEn: "Jal El Dib", nameAr: "جل الديب", aliases: ["Jall Ed-Did", "Jall Ed-Dib", "Jal Ed Dib"] },
  "22351": { nameEn: "Zalka", nameAr: "الزلقا", aliases: ["Zalqa", "El Zalka"] },
  "36111": { nameEn: "Bcharre", nameAr: "بشري", aliases: ["Bcharreh", "Bsharri", "Bcharré"] },
  // Two COD-AB polygons whose adm3_name was mislabeled "Litige" even though adm3_name1 carries a real village name:
  "53002": { nameEn: "Hawarta", nameAr: "حوارته", aliases: ["Haouarta", "Hawartah", "حوارتة"] },
  "55002": { nameEn: "Mazraat Deir El Aachayer", nameAr: "مزرعة دير العشاير", aliases: ["Mazraat Deir El-Aachayer", "Deir El Aachayer"] },
};

/**
 * Curated Beirut & Greater Beirut / student-hub urban neighborhoods that do not exist as
 * standalone COD-AB ADM3 cadasters. Each is parented to its city/district with coordinates.
 */
export const CURATED_URBAN_NEIGHBORHOODS = [
  // Beirut student neighborhoods
  { slug: "bliss", nameEn: "Bliss", nameAr: "بليس", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8998, lng: 35.4816, aliases: ["Bliss Street", "AUB", "شارع بليس"] },
  { slug: "clemenceau", nameEn: "Clemenceau", nameAr: "كليمنصو", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8977, lng: 35.4926, aliases: ["Clemenceau Beirut", "كليمنصو بيروت"] },
  { slug: "kantari", nameEn: "Kantari", nameAr: "القنطاري", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8959, lng: 35.4959, aliases: ["Qantari", "Al Kantari", "Al Qantari", "قنطاري"] },
  { slug: "koreitem", nameEn: "Koreitem", nameAr: "قريطم", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8926, lng: 35.4792, aliases: ["Qoraytem", "Qoreitem", "Koraytem", "LAU", "قريطم"] },
  { slug: "manara", nameEn: "Manara", nameAr: "المنارة", cityId: "city:beirut", districtPcode: "LB11", lat: 33.9006, lng: 35.4718, aliases: ["Al Manara", "El Manara", "منارة"] },
  { slug: "raouche", nameEn: "Raouche", nameAr: "الروشة", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8898, lng: 35.4728, aliases: ["Raoucheh", "Rawche", "Rawsheh", "Raouché", "روشة"] },
  { slug: "tallet-el-khayat", nameEn: "Tallet El Khayat", nameAr: "تلة الخياط", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8861, lng: 35.4867, aliases: ["Tallet Al Khayat", "Tallet Khayat", "Talat El Khayat", "تلة الخيّاط"] },
  { slug: "mar-elias", nameEn: "Mar Elias", nameAr: "مار الياس", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8842, lng: 35.4932, aliases: ["Mar Ilyas", "مار إلياس"] },
  { slug: "sanayeh", nameEn: "Sanayeh", nameAr: "الصنائع", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8935, lng: 35.4902, aliases: ["Al Sanayeh", "صنائع"] },
  { slug: "monot", nameEn: "Monot", nameAr: "مونو", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8919, lng: 35.5094, aliases: ["Monnot", "Monot Street", "شارع مونو"] },
  { slug: "sodeco", nameEn: "Sodeco", nameAr: "سوديكو", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8886, lng: 35.5103, aliases: ["Sodeco Square", "USJ"] },
  { slug: "sassine", nameEn: "Sassine", nameAr: "ساسين", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8885, lng: 35.5186, aliases: ["Sassine Square", "ساحة ساسين"] },
  { slug: "geitawi", nameEn: "Geitawi", nameAr: "الجعيتاوي", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8952, lng: 35.5236, aliases: ["Jeitawi", "Geitaoui", "جعيتاوي"] },
  { slug: "sioufi", nameEn: "Sioufi", nameAr: "السيوفي", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8855, lng: 35.5245, aliases: ["Syoufi", "Al Sioufi", "سيوفي"] },
  { slug: "tabaris", nameEn: "Tabaris", nameAr: "تباريس", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8924, lng: 35.5146, aliases: ["Tabaris Square"] },
  { slug: "corniche-el-mazraa", nameEn: "Corniche El Mazraa", nameAr: "كورنيش المزرعة", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8824, lng: 35.4962, aliases: ["Kornish El Mazraa"] },
  { slug: "cola", nameEn: "Cola", nameAr: "الكولا", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8764, lng: 35.4959, aliases: ["Al Cola", "كولا"] },
  { slug: "karantina", nameEn: "Karantina", nameAr: "الكرنتينا", cityId: "city:beirut", districtPcode: "LB11", lat: 33.8998, lng: 35.5335, aliases: ["Quarantina", "كرنتينا"] },
  // Greater Beirut / Jounieh student-hub neighborhoods
  { slug: "hazmieh", nameEn: "Hazmieh", nameAr: "الحازمية", cityId: null, districtPcode: "LB32", lat: 33.8576, lng: 35.5416, aliases: ["Hazmiyeh", "El Hazmieh", "حازمية"] },
  { slug: "ghobeiry", nameEn: "Ghobeiry", nameAr: "الغبيري", cityId: null, districtPcode: "LB32", lat: 33.8588, lng: 35.5056, aliases: ["Ghobeiri", "Ghobayri", "غبيري"] },
  { slug: "adonis", nameEn: "Adonis", nameAr: "أدونيس", cityId: "city:jounieh", districtPcode: "LB35", lat: 33.9636, lng: 35.6226, aliases: ["Adonis Keserwan", "ادونيس"] },
  { slug: "sarba", nameEn: "Sarba", nameAr: "صربا", cityId: "city:jounieh", districtPcode: "LB35", lat: 33.9756, lng: 35.6258, aliases: ["Jounieh Sarba", "صربا جونيه"] },
  { slug: "haret-sakhr", nameEn: "Haret Sakhr", nameAr: "حارة صخر", cityId: "city:jounieh", districtPcode: "LB35", lat: 33.9866, lng: 35.6431, aliases: ["Haret Sakher", "حارة صخر جونيه"] },
  { slug: "el-mina", nameEn: "El Mina", nameAr: "المينا", cityId: "city:tripoli", districtPcode: "LB56", lat: 34.4488, lng: 35.8142, aliases: ["Mina Tripoli", "Al Mina", "ميناء طرابلس"] },
  // Matn Greater Beirut neighborhoods (coordinates verified via OpenStreetMap: node/4862871466 & way/301095735)
  { slug: "rawda", nameEn: "Rawda", nameAr: "الروضة", cityId: null, districtPcode: "LB36", lat: 33.88027, lng: 35.55657, aliases: ["Rawda", "Rawdah", "Raouda", "Er Raouda", "Al Rawda", "الروضة"] },
  { slug: "new-rawda", nameEn: "New Rawda", nameAr: "نيو روضة", cityId: null, districtPcode: "LB36", lat: 33.87509, lng: 35.56081, aliases: ["New Rawda", "Nouvelle Raouda", "Nouvelle Rawda", "New Rawdah", "نيو روضة"] },
];

/**
 * Everyday English aliases attached to existing COD-AB ADM3 localities (no new rows created).
 * Imported with source='curated' in import-gazetteer.mjs so they survive every re-import.
 */
export const CODAB_LOCALITY_CURATED_ALIASES = {
  "loc:deir-mar-roukoz": ["Mar Roukoz"],
  "loc:baouchriyeh": ["Bouchrieh", "Bauchrieh"],
  "loc:mansouriyet-el-matn": ["Mansourieh"],
  "loc:aain-saadeh": ["Ain Saadeh"],
  "loc:naqqach": ["Naccache"],
  "loc:laylakeh": ["Laylaki"],
  "loc:zouk-mkayel": ["Zouk Mikael"],
  "loc:jounie-ghadir": ["Ghadir"],
  "loc:sahel-aalma": ["Sahel Alma"],
};
