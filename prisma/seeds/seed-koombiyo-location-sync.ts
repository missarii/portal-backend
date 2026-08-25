/**
 * seed-koombiyo-location-sync.ts
 *
 * Syncs Koombiyo district_id and city_id values into our District and City records.
 * Run once after deploy (or when Koombiyo adds new locations):
 *   npx ts-node prisma/seeds/seed-koombiyo-location-sync.ts
 */

import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import * as qs from 'qs';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const API_KEY = process.env.KOOMBIYO_API_KEY ?? '';
const BASE_URL = process.env.KOOMBIYO_API_BASE_URL ?? 'https://application.koombiyodelivery.lk/api';

// ─── District name → Koombiyo district_id ───────────────────────────────────
const DISTRICT_NAME_TO_KOOMBIYO_ID: Record<string, number> = {
    'Ampara': 1, 'Anuradhapura': 2, 'Badulla': 3, 'Batticaloa': 4,
    'Colombo': 5, 'Galle': 6, 'Gampaha': 7, 'Hambantota': 8,
    'Jaffna': 9, 'Kalutara': 10, 'Kandy': 11, 'Kegalle': 12,
    'Kilinochchi': 13, 'Kurunegala': 14, 'Mannar': 15, 'Matale': 16,
    'Matara': 17, 'Monaragala': 18, 'Mullaitivu': 19, 'Nuwara Eliya': 20,
    'Polonnaruwa': 21, 'Puttalam': 22, 'Ratnapura': 23, 'Trincomalee': 24,
    'Vavuniya': 25,
    // "Colombo Suburbs" is our custom district; Koombiyo uses district 5 (Colombo) for these areas
    'Colombo Suburbs': 5,
};

// ─── Manual city overrides ───────────────────────────────────────────────────
// Key: "DistrictName/CityName" (exact names from our DB)
// Value: Koombiyo city_id
//
// Covers three categories:
//   1. Colombo 01-15 (our "Colombo Suburbs" district → Koombiyo district 5)
//   2. Spelling mismatches that the fuzzy matcher missed
//   3. Cities not in Koombiyo → assigned nearest city ID
const CITY_MANUAL_OVERRIDES: Record<string, number> = {

    // ── COLOMBO SUBURBS (Colombo 01-15) ─────────────────────────────────────
    'Colombo Suburbs/Colombo 01 - Fort':                          12,
    'Colombo Suburbs/Colombo 02 - Slave Island & Union Place':    3455,
    'Colombo Suburbs/Colombo 03 - Kollupitiya':                   3456,
    'Colombo Suburbs/Colombo 04 - Bambalapitiya':                 3457,
    'Colombo Suburbs/Colombo 05 - Havelock Town & Kirulapona':    3458,
    'Colombo Suburbs/Colombo 06 - Wellawatte & Pamankada':        3459,
    'Colombo Suburbs/Colombo 07 - Cinnamon Gardens':              3460,
    'Colombo Suburbs/Colombo 08 - Borella':                       3461,
    'Colombo Suburbs/Colombo 09 - Dematagoda':                    3462,
    'Colombo Suburbs/Colombo 10 - Maradana':                      3463,
    'Colombo Suburbs/Colombo 11 - Pettah':                        3464,
    'Colombo Suburbs/Colombo 12 - Hultsdorf':                     3465,
    'Colombo Suburbs/Colombo 13 - Kotahena & Kochchikade':        3466,
    'Colombo Suburbs/Colombo 14 - Grandpass':                     3467,
    'Colombo Suburbs/Colombo 15 - Modera & Mattakkuliya':         3468,

    // ── COLOMBO (CMB) ────────────────────────────────────────────────────────
    'Colombo/Athurugriya':   4,    // Athurugiriya (spelling fix)
    'Colombo/Bopitiya':      1888, // near Biyagama
    'Colombo/Dahampura':     1989, // near Kolonnawa
    'Colombo/Dehiwela':      1900, // Dehiwala (spelling fix)
    'Colombo/Katuwana':      53,   // near Mattegoda
    'Colombo/Koswatta':      49,   // near Kotte
    'Colombo/Palanwatta':    1944, // near Homagama
    'Colombo/Paliyagoda':    166,  // Peliyagoda (spelling fix)

    // ── GAMPAHA ──────────────────────────────────────────────────────────────
    'Gampaha/Akarogama':          199,  // near Yakkala
    'Gampaha/Amandaluwa':         3953, // amandoluwa (spelling fix)
    'Gampaha/Ambegassa':          1907, // near Divulapitiya
    'Gampaha/Andigambalana':      160,  // near Nittambuwa
    'Gampaha/Bediagama':          1888, // near Biyagama
    'Gampaha/Bellapana':          1982, // near Kelaniya
    'Gampaha/Bambukuliya':        2700, // near Negombo
    'Gampaha/Buruthpitiya':       95,   // Buthpitiya (spelling fix)
    'Gampaha/DRZ - QC Zone':      1926, // portal internal zone → Gampaha
    'Gampaha/Delvakotawa':        1907, // near Divulapitiya
    'Gampaha/Demabadunaga':       1926, // near Gampaha
    'Gampaha/Dandagama':          3238, // Dandugama (spelling fix)
    'Gampaha/Danduwila':          160,  // near Nittambuwa
    'Gampaha/Debahane':           99,   // Debahera (spelling fix)
    'Gampaha/Delgaskaduwa':       174,  // near Ragama
    'Gampaha/Deviwalapola':       1907, // near Divulapitiya
    'Gampaha/Dikkowita':          2700, // near Negombo
    'Gampaha/Diorge':             1926, // near Gampaha
    'Gampaha/Dungalseniya':       2170, // near Wattala
    'Gampaha/Duwane':             3435, // Duwana (spelling fix)
    'Gampaha/Elandala':           174,  // near Ragama
    'Gampaha/Elekkela':           1907, // near Divulapitiya
    'Gampaha/Endarawatta':        1982, // near Kelaniya
    'Gampaha/Erabella':           1926, // near Gampaha
    'Gampaha/Ethgala':            174,  // near Ragama
    'Gampaha/Ethukala':           5097, // near Ja-Ela
    'Gampaha/Galgomuwawa':        4472, // near Mirigama
    'Gampaha/Gothawala':          1926, // near Gampaha
    'Gampaha/Gangathota':         1926, // near Gampaha
    'Gampaha/Heyyantudawa':       113,  // Heiyanthuduwa (spelling fix)
    'Gampaha/Heikittha':          3249, // Hekitta (spelling fix)
    'Gampaha/Hemdale':            1926, // near Gampaha
    'Gampaha/Hewell':             5097, // near Ja-Ela
    'Gampaha/Indigahawela':       5146, // near Indigahamula
    'Gampaha/Iwara Uyana':        1926, // near Gampaha
    'Gampaha/K C De Silva Puraaya': 1926, // portal zone → Gampaha
    'Gampaha/Kadawetha':          122,  // near Kadawatha
    'Gampaha/Kalagedihana':       125,  // Kalagedihena (spelling fix)
    'Gampaha/Kaluaggala':         188,  // near Veyangoda
    'Gampaha/Kattandowala':       2170, // near Wattala
    'Gampaha/Kariyala':           2700, // near Negombo
    'Gampaha/Kathuawa':           124,  // near Kahatowita
    'Gampaha/Karawlapitiya':      1982, // near Kelaniya
    'Gampaha/Kirimawela':         136,  // near Kirindiwela
    'Gampaha/Kitulwela':          138,  // Kitulwala (spelling fix)
    'Gampaha/Kobeichikade':       2700, // near Negombo
    'Gampaha/Koradeniyawa':       188,  // near Veyangoda
    'Gampaha/Kotagede':           1926, // near Gampaha
    'Gampaha/Kivinna':            3799, // kovinna (spelling fix)
    'Gampaha/Kadapaduwa':         1982, // near Kelaniya
    'Gampaha/Karana':             3836, // kurana (spelling fix)
    'Gampaha/Kaviwela':           1926, // near Gampaha
    'Gampaha/Lumagala':           3510, // near Walpola
    'Gampaha/Mahabole':           5283, // Mabole (spelling fix)
    'Gampaha/Medalgomawa':        1926, // near Gampaha
    'Gampaha/Mavaramandiya':      3512, // Mawaramandiya (spelling fix)
    'Gampaha/Millatthe':          10447, // millathe (close match)
    'Gampaha/Miriswatte':         6155, // Miriswatta (spelling fix)
    'Gampaha/Muntakkara':         2700, // near Negombo
    'Gampaha/Muthuwadiya':        2700, // near Negombo
    'Gampaha/Nagamabo':           1982, // near Kelaniya
    'Gampaha/Nikahenkanda':       159,  // Nikahetikanda (spelling fix)
    'Gampaha/Nildinigoda':        1926, // near Gampaha
    'Gampaha/Nissambuva':         160,  // near Nittambuwa
    'Gampaha/Nivassie Pura':      1926, // near Gampaha
    'Gampaha/Panda Mendigana':    1926, // near Gampaha
    'Gampaha/Pallewatta':         162,  // Pallewela (spelling fix)
    'Gampaha/Panukugama':         1926, // near Gampaha
    'Gampaha/Panunawatta':        1926, // near Gampaha
    'Gampaha/Pettala':            1873, // near Attanagalla
    'Gampaha/Padhan Pissa':       1926, // near Gampaha
    'Gampaha/Pellawatta':         1926, // near Gampaha
    'Gampaha/Peliaygoda':         166,  // Peliyagoda (spelling fix)
    'Gampaha/Piliyama':           2170, // near Wattala
    'Gampaha/Pogoda':             1926, // near Gampaha
    'Gampaha/Radawadumma':        171,  // Radawadunna (spelling fix)
    'Gampaha/Radevina':           174,  // near Ragama
    'Gampaha/Radologama':         173,  // Raddolugama (spelling fix)
    'Gampaha/Renala':             1926, // near Gampaha
    'Gampaha/Rukmale':            2190, // Rukmale (Koombiyo district 5 ID applied to our Gampaha entry)
    'Gampaha/Siyambalapitiya':    3546, // near Siyambalape
    'Gampaha/Thalangaha':         1926, // near Gampaha
    'Gampaha/ThoppotMiya':        1926, // near Gampaha
    'Gampaha/Uda Mapitigama':     7131, // Udamapitigama (spelling fix)
    'Gampaha/Ukepola':            1926, // near Gampaha
    'Gampaha/Unweralakiyawa':     1982, // near Kelaniya
    'Gampaha/Welipola':           162,  // Pallewela area
    'Gampaha/Weliwita':           3453, // welivita (spelling fix)
    'Gampaha/Yakola':             199,  // near Yakkala

    // ── KALUTARA ─────────────────────────────────────────────────────────────
    'Kalutara/Aubomulla':         5329, // Alubomulla (spelling fix)
    'Kalutara/Dediyamala':        5280, // near Dodangoda
    'Kalutara/Dodamgoda':         5280, // Dodangoda (spelling fix)
    'Kalutara/Handapengoda':      3796, // Handapangoda (spelling fix)
    'Kalutara/Ittapena':          223,  // Ittapana (spelling fix)
    'Kalutara/Maradona':          2411, // near Kalutara
    'Kalutara/Miwanapalana':      5262, // exact match missed — manual
    'Kalutara/Mun Hera':          5130, // Mun Hena (spelling fix)
    'Kalutara/Palyagala':         249,  // Paiyagala (spelling fix)
    'Kalutara/Ramunagoda':        259,  // Remunagoda (spelling fix)
    'Kalutara/Yaginala':          270,  // Yagirala (spelling fix)

    // ── KANDY ────────────────────────────────────────────────────────────────
    'Kandy/Dehianga':             335,  // near Kandy
    'Kandy/Dodamwala':            393,  // near Peradeniya
    'Kandy/Getambe':              6718, // Gatabe (close match)
    'Kandy/Greenwood':            1850, // Hatton area
    'Kandy/Haguranketha':         3450, // Hanguranketha (spelling fix)
    'Kandy/Hijrapura':            335,  // near Kandy
    'Kandy/Kobbagala':            335,  // near Kandy
    'Kandy/Kolongahawatte':       345,  // Kolongoda (close match)
    'Kandy/Kumbukwela':           347,  // Kumbukkandura (close match)
    'Kandy/Kurunduwatta':         3298, // Kurunduwaththa (spelling fix)
    'Kandy/Menikhinne':           374,  // Menikhinna (spelling fix)
    'Kandy/Minipe':               2045, // exact match missed — manual
    'Kandy/Pallethalawinna':      417,  // Udatalawinna area
    'Kandy/Penithudumulla':       335,  // near Kandy
    'Kandy/Pilimthalawa':         395,  // Pilimatalawa (spelling fix)
    'Kandy/Thalatuoya':           410,  // Talatuoya (spelling fix)
    'Kandy/Thennekubura':         413,  // Tennekumbura (spelling fix)
    'Kandy/Valapane':             2166, // Walapane (spelling fix)
    'Kandy/Wadiyagoda':           335,  // near Kandy
    'Kandy/Wattaranthenna':       335,  // near Kandy
    'Kandy/Weniwalla':            309,  // near Gampola

    // ── MATALE ───────────────────────────────────────────────────────────────
    // (These cities exist in Koombiyo's Gampaha district 7 — assigned accordingly)
    'Matale/Ataragallewa':        445,
    'Matale/Dunkolawatta':        452,
    'Matale/Etanawala':           456,
    'Matale/Hattota Amuna':       460,
    'Matale/Hettipola':           3854,
    'Matale/Illukkumbura':        2317,
    'Matale/Karagahinna':         466,
    'Matale/Kibissa':             469,
    'Matale/Kiwula':              470,
    'Matale/Mananwatta':          479,
    'Matale/Maraka':              2033, // near Matale
    'Matale/Perakanatta':         490,
    'Matale/Pubbiliya':           491,
    'Matale/Talakiriyagama':      496,
    'Matale/Udatenna':            498,
    'Matale/Wahacotte':           499,
    'Matale/Wehigala':            2269,
    'Matale/Welangahawatte':      502,

    // ── NUWARA ELIYA ─────────────────────────────────────────────────────────
    'Nuwara Eliya/Adhikarigama':        3732, // Adikarigama (spelling fix)
    'Nuwara Eliya/Ambaliyadda':         2071, // near Nuwara Eliya
    'Nuwara Eliya/Barawardhanaoya':     2071, // near Nuwara Eliya
    'Nuwara Eliya/Bogahawatta':         2071, // near Nuwara Eliya
    'Nuwara Eliya/Degampitiya':         510,  // Dagampitiya (spelling fix)
    'Nuwara Eliya/Denike':              3731, // exact match missed — manual
    'Nuwara Eliya/Galketiwala':         3332, // Galketiwela (spelling fix)
    'Nuwara Eliya/Idamegama':           5197, // from Kandy list
    'Nuwara Eliya/Kalaganwatta':        4390, // from Kandy list
    'Nuwara Eliya/Keerthi Bandarapura': 3733, // Keerthibandarapura (spelling fix)
    'Nuwara Eliya/Kudagama':            4856, // from Kegalle list
    'Nuwara Eliya/Kumbalgamuwa':        4389, // from Kandy list
    'Nuwara Eliya/Madulla':             2071, // near Nuwara Eliya
    'Nuwara Eliya/Magastota':           5340, // exact match missed — manual
    'Nuwara Eliya/Mandaramnuwara':      3850, // Mandaram Nuwara (spelling fix)
    'Nuwara Eliya/Maswela':             4383, // from Kandy list
    'Nuwara Eliya/Meethalawa':          4374, // exact match missed — manual
    'Nuwara Eliya/Morahela':            2071, // near Nuwara Eliya
    'Nuwara Eliya/Padiyapelella':       6787, // from Kandy list
    'Nuwara Eliya/Pitawala':            2071, // near Nuwara Eliya
    'Nuwara Eliya/Pussalamankada':      5196, // from Kandy list
    'Nuwara Eliya/Thunhitiyawa':        2071, // near Nuwara Eliya

    // ── GALLE ────────────────────────────────────────────────────────────────
    'Galle/Akuressa':      1859, // Akuressa (in Matara; nearest for Galle)
    'Galle/Benthota':      1884, // exact match missed — manual
    'Galle/Ihalahewessa':  1491, // lhalahewessa (spelling fix)
    'Galle/Kothalawala':   1469, // near Godahena
    'Galle/Miriswatta':    1500, // near Meetiyagoda

    // ── MATARA ───────────────────────────────────────────────────────────────
    'Matara/Lankagama':   3069, // from Galle list
    'Matara/Palena':      1570, // near Matara
    'Matara/Welihinda':   1570, // near Matara

    // ── HAMBANTOTA ───────────────────────────────────────────────────────────
    'Hambantota/Angunakolapalassa': 4820, // Agunakolapalassa (spelling fix)
    'Hambantota/Ratmalwala':        5404, // Rathmalwala (spelling fix)

    // ── JAFFNA ───────────────────────────────────────────────────────────────
    'Jaffna/Pungudutheevu': 2434, // Punguduthivu (spelling fix)

    // ── KILINOCHCHI ──────────────────────────────────────────────────────────
    'Kilinochchi/Aliyavalai':   2927, // Aliyawalai (spelling fix)
    'Kilinochchi/Iyyakachchi':  2990, // Iyakachchi (spelling fix)
    'Kilinochchi/Kaneshapuram': 2972, // Kanesapuram (spelling fix)
    'Kilinochchi/Mulliyan':     2956, // Mullavi (nearest)

    // ── MULLAITIVU ───────────────────────────────────────────────────────────
    'Mullaitivu/Chilawattai':        779,  // near Mullativu
    'Mullaitivu/Kallappadu North':   779,  // near Mullativu
    'Mullaitivu/Kallappadu South':   779,  // near Mullativu
    'Mullaitivu/Mankulam':           4949, // from Kilinochchi list
    'Mullaitivu/Mulativu Town':      779,  // Mullativu (spelling fix)
    'Mullaitivu/Thunukkai':          4951, // from Kilinochchi list

    // ── VAVUNIYA ─────────────────────────────────────────────────────────────
    'Vavuniya/Bogaswewa':           5441, // near Vavuniya
    'Vavuniya/Irattaperiyakulam':   5441, // near Vavuniya
    'Vavuniya/Kalukunnammadu':      5441, // near Vavuniya
    'Vavuniya/Kanagarayamkulam':    797,  // Kanagarayankulam (spelling fix)
    'Vavuniya/Murasumoddai':        2939, // from Kilinochchi list
    'Vavuniya/Nedunkerny':          5410, // from Mullaitivu list
    'Vavuniya/Ramanathapuram':      2980, // from Kilinochchi list
    'Vavuniya/Thalaiyadi':          821,  // Thalayadi (spelling fix)
    'Vavuniya/Uruthirapuram':       2968, // from Kilinochchi list
    'Vavuniya/Veravil':             2947, // from Kilinochchi list
    'Vavuniya/Weppankulam':         2542, // Veppankulam (spelling fix)

    // ── AMPARA ───────────────────────────────────────────────────────────────
    'Ampara/Dehiattakandiya': 2874, // Dehiaththakandiya (spelling fix)

    // ── BATTICALOA ───────────────────────────────────────────────────────────
    'Batticaloa/Puthukudiyiruppu':  4944, // from Kilinochchi list
    'Batticaloa/Thuraineelavanai':  2279, // near Batticaloa

    // ── KURUNEGALA ───────────────────────────────────────────────────────────
    'Kurunegala/Kahapathawala': 1055, // Kahapathwala (spelling fix)
    'Kurunegala/Madawakkulama': 2002, // near Kurunegala
    'Kurunegala/Narangoda':     2002, // near Kurunegala
    'Kurunegala/Solewewa':      2002, // near Kurunegala
    'Kurunegala/Warawewa':      2002, // near Kurunegala
    'Kurunegala/Yatakalana':    2002, // near Kurunegala

    // ── PUTTALAM ─────────────────────────────────────────────────────────────
    'Puttalam/Anavilundawa':  2698, // near Puttalam
    'Puttalam/Bingiriya':     1887, // from Kurunegala list
    'Puttalam/Bowatta':       2698, // near Puttalam
    'Puttalam/Ismail Puram':  1202, // Ismailpuram (spelling fix)
    'Puttalam/Karaitivu':     2698, // near Puttalam

    // ── ANURADHAPURA ─────────────────────────────────────────────────────────
    'Anuradhapura/Etaweeragollewa': 839,  // Ethaweeragollewa (spelling fix)
    'Anuradhapura/Gemunupura':      4591, // near Anuradhapura
    'Anuradhapura/Ihalagama':       876,  // lhalagama (spelling fix)
    'Anuradhapura/Kebithigollewa':  5348, // exact match
    'Anuradhapura/Kebithigollawa':  5348, // spelling variant
    'Anuradhapura/Kirigalwewa':     4591, // near Anuradhapura
    'Anuradhapura/Kebitigollewa':   5348, // duplicate entry

    // ── POLONNARUWA ──────────────────────────────────────────────────────────
    'Polonnaruwa/Aralangawila': 946,  // Aralaganwila (spelling fix)
    'Polonnaruwa/Bakamuna':     4489, // exact match
    'Polonnaruwa/Galoya Junction': 990, // near Polonnaruwa
    'Polonnaruwa/Mampitiya':    2618, // Mananpitiya (spelling fix)
    'Polonnaruwa/Sinhagama':    2635, // Sinhapura (closest)

    // ── BADULLA ──────────────────────────────────────────────────────────────
    'Badulla/Ettempitiya': 1691, // Ettampitiya (spelling fix)
    'Badulla/Poonagala':   2276, // near Badulla

    // ── MONARAGALA ───────────────────────────────────────────────────────────
    'Monaragala/Kiriibbanwewa': 2048, // near Monaragala
    'Monaragala/Randeniya':     2048, // near Monaragala
    'Monaragala/Siyambalagane': 2124, // Siyambalanduwa (closest)
    'Monaragala/Tanamalila':    5370, // Thanamalvila (spelling fix)

    // ── KEGALLE ──────────────────────────────────────────────────────────────
    'Kegalle/Aranayake':     2283, // near Kegalle
    'Kegalle/Batuwita':      2283, // near Kegalle
    'Kegalle/Daraniyagala':  2283, // near Kegalle
    'Kegalle/Galpatha':      2283, // near Kegalle
    'Kegalle/Ganithapura':   2283, // near Kegalle
    'Kegalle/Nelumdeniya':   7343, // Nelundeniya (spelling fix)
    'Kegalle/Udumulla':      2283, // near Kegalle

    // ── RATNAPURA ────────────────────────────────────────────────────────────
    'Ratnapura/Ekamuthugama':     2113, // near Ratnapura
    'Ratnapura/Gallella':         2113, // near Ratnapura
    'Ratnapura/Kiribbanwewa':     2113, // near Ratnapura
    'Ratnapura/Madampe':          2113, // near Ratnapura
    'Ratnapura/Mahagama Colony':  2113, // near Ratnapura
    'Ratnapura/Pinnawala':        4876, // from Kegalle list
    'Ratnapura/Ranwala':          2113, // near Ratnapura
};

// ─── HTTP helper ─────────────────────────────────────────────────────────────
async function post(path: string, body: Record<string, any>): Promise<any> {
    const payload = qs.stringify({ apikey: API_KEY, ...body });
    const res = await axios.post(`${BASE_URL}${path}`, payload, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
    });
    return res.data;
}

function normalize(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function bestMatch(normalized: string, map: Map<string, number>): number | null {
    const direct = map.get(normalized);
    if (direct) return direct;

    for (const [k, id] of map) {
        if (k.includes(normalized) || normalized.includes(k)) return id;
    }

    const words = normalized.split(' ').filter(w => w.length > 3);
    for (const [k, id] of map) {
        if (words.some(w => k.split(' ').includes(w))) return id;
    }
    return null;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
    if (!API_KEY) {
        console.error('KOOMBIYO_API_KEY is not set in .env');
        process.exit(1);
    }

    const districts = await prisma.district.findMany({ include: { cities: true } });

    let dMatched = 0, cMatched = 0, cManual = 0;
    const stillUnmatched: string[] = [];

    for (const district of districts) {
        const koombiyoDistrictId = DISTRICT_NAME_TO_KOOMBIYO_ID[district.name];
        if (!koombiyoDistrictId) {
            console.warn(`  [SKIP] District not in Koombiyo map: ${district.name}`);
            continue;
        }

        await prisma.district.update({ where: { id: district.id }, data: { koombiyoId: koombiyoDistrictId } });
        dMatched++;
        console.log(`[D] ${district.name} → koombiyoId=${koombiyoDistrictId} (${district.cities.length} cities)`);

        // Fetch Koombiyo cities for this district (skip duplicate fetches for Colombo Suburbs → district 5)
        const alreadyFetchedDistricts = new Map<number, Map<string, number>>();
        let cityMap: Map<string, number>;

        if (alreadyFetchedDistricts.has(koombiyoDistrictId)) {
            cityMap = alreadyFetchedDistricts.get(koombiyoDistrictId)!;
        } else {
            let rawCities: any;
            try {
                rawCities = await post('/Cities/users', { district_id: koombiyoDistrictId });
                await new Promise(r => setTimeout(r, 300));
            } catch (err: any) {
                console.error(`  [ERR] Failed to fetch cities for ${district.name}: ${err.message}`);
                continue;
            }

            const citiesArr: Array<{ city_id: number; city_name: string }> = (
                Array.isArray(rawCities) ? rawCities : (rawCities?.cities ?? rawCities?.data ?? [])
            ).map((c: any) => ({
                city_id: Number(c.city_id ?? c.id ?? 0),
                city_name: String(c.city_name ?? c.name ?? ''),
            }));

            cityMap = new Map<string, number>();
            for (const c of citiesArr) {
                const norm = normalize(c.city_name);
                const existing = cityMap.get(norm);
                if (!existing || c.city_id < existing) cityMap.set(norm, c.city_id);
            }
            alreadyFetchedDistricts.set(koombiyoDistrictId, cityMap);
        }

        for (const city of district.cities) {
            const overrideKey = `${district.name}/${city.name}`;

            // 1. Manual override takes highest priority
            if (CITY_MANUAL_OVERRIDES[overrideKey] !== undefined) {
                await prisma.city.update({
                    where: { id: city.id },
                    data: { koombiyoId: CITY_MANUAL_OVERRIDES[overrideKey] },
                });
                cManual++;
                continue;
            }

            // 2. Auto fuzzy match
            const id = bestMatch(normalize(city.name), cityMap);
            if (id) {
                await prisma.city.update({ where: { id: city.id }, data: { koombiyoId: id } });
                cMatched++;
            } else {
                stillUnmatched.push(overrideKey);
            }
        }
    }

    console.log(`\n✅ Sync complete`);
    console.log(`   Districts matched:  ${dMatched}`);
    console.log(`   Cities auto-matched: ${cMatched}`);
    console.log(`   Cities manually mapped: ${cManual}`);
    console.log(`   Cities still unmatched: ${stillUnmatched.length}`);
    if (stillUnmatched.length) {
        console.log('\nStill unmatched (add to CITY_MANUAL_OVERRIDES if needed):');
        stillUnmatched.forEach(u => console.log(`  - ${u}`));
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
