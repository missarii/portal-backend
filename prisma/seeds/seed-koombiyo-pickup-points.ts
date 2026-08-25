/**
 * Seed Script for Koombiyo Delivery Pickup Points
 *
 * Seeds all 100 Koombiyo branch locations with relations to existing District and City records.
 * Creates any cities not already present in the existing location seed.
 * Branch #49 "KMB Galle" is seeded as inactive (isActive: false).
 *
 * Run with: npx ts-node prisma/seeds/seed-koombiyo-pickup-points.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function cleanPhone(raw: string): string | null {
    if (!raw || !raw.trim()) return null;
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits.length < 7) return null;
    // Sri Lanka numbers: 9 digits without leading 0 → prepend 0
    if (digits.length === 9) return '0' + digits;
    if (digits.length === 10) return digits;
    // Tolerate 7–8 digit landlines
    if (digits.length >= 7) return digits;
    return null;
}

function phones(...raw: string[]): string[] {
    return raw.map(cleanPhone).filter((p): p is string => p !== null);
}

// districtCode → exact DB city name
// City naming follows the same convention as the existing location seed and FED seeder
// (major district capitals use the "Town" suffix where that city record already exists)
const BRANCHES: {
    name: string;
    districtCode: string;
    cityName: string;
    address: string;
    phoneNumbers: string[];
    isActive?: boolean;
}[] = [
    {
        name: 'Akkaraipattu',
        districtCode: 'AMP',
        cityName: 'Akkaraipattu',
        address: 'No 51, Ampara Road, Akkaraipattu',
        phoneNumbers: phones('0771470895', '0672223844'),
    },
    {
        name: 'Ambalangoda',
        districtCode: 'GLL',
        cityName: 'Ambalangoda',
        address: 'No: 658 5C Namal Sewana, Sadha Mulla, Batapola',
        phoneNumbers: phones('0761413489', '0912262168'),
    },
    {
        name: 'Ambalantota',
        districtCode: 'HBT',
        cityName: 'Ambalantota',
        address: 'No 15A Waduruppa Road, Ambalantota',
        phoneNumbers: phones('0742830017', '0472225866'),
    },
    {
        name: 'Ampara',
        districtCode: 'AMP',
        cityName: 'Ampara Town',
        address: 'E/56/2 Buddangala Road, Ampara',
        phoneNumbers: phones('0761435321', '0632223955'),
    },
    {
        name: 'Anuradhapura',
        districtCode: 'ANP',
        cityName: 'Anuradhapura Town',
        address: 'No 829, Stage Two, Anuradhapura',
        phoneNumbers: phones('0760893234', '0252234818'),
    },
    {
        name: 'Anuradhapura - Fulfilment',
        districtCode: 'ANP',
        cityName: 'Anuradhapura Town',
        address: 'No. 596/50, JR Jaya Mawatha, 1 Piyawara, Anuradhapura',
        phoneNumbers: phones('0741413989'),
    },
    {
        name: 'Badulla',
        districtCode: 'BDL',
        cityName: 'Badulla Town',
        address: '33, Kanupelalla Rd, Badulla',
        phoneNumbers: phones('0764401261', '0552233155'),
    },
    {
        name: 'Balangoda',
        districtCode: 'RTN',
        cityName: 'Balangoda',
        address: 'No 46/A 4,5 Mugunamale Para, Dorawela, Balangoda',
        phoneNumbers: phones('0761414154', '0452288717'),
    },
    {
        name: 'Bandarawela',
        districtCode: 'BDL',
        cityName: 'Bandarawela',
        address: 'No 2A, VCT, Welimada Road, Bandarawela',
        phoneNumbers: phones('0741425482', '0572223686'),
    },
    {
        name: 'Batticaloa - Fulfillment',
        districtCode: 'BTL',
        cityName: 'Batticaloa Town',
        address: 'No: 19 Collect Lane, Batticaloa',
        phoneNumbers: phones('0761423487', '0652051818'),
    },
    {
        name: 'Bibila',
        districtCode: 'MNG',
        cityName: 'Bibila',
        address: 'In front of Police Station, Bibila',
        phoneNumbers: phones('0761413165', '0552257171'),
    },
    {
        name: 'Chilaw',
        districtCode: 'PUT',
        cityName: 'Chilaw',
        address: 'No. 55 Coraya Mawatha, Chilaw',
        phoneNumbers: phones('0765467584', '0322223688'),
    },
    {
        name: 'Colombo',
        districtCode: 'CMB',
        cityName: 'Colombo 05',
        address: 'No.255/2 Kirula Road Narahanpita Colombo 05',
        phoneNumbers: phones('0761413009', '0112186313'),
    },
    {
        name: 'Dambulla',
        districtCode: 'MTL',
        cityName: 'Dambulla',
        address: 'Main Bus Stand, Dambulla',
        phoneNumbers: phones('0761413992'),
    },
    {
        name: 'Dambulla - Fulfillment',
        districtCode: 'MTL',
        cityName: 'Dambulla',
        address: 'No. 774, In front of Dambulla Ceramic, Kandy Road, Dambulla',
        phoneNumbers: phones('0761413548', '0662285246'),
    },
    {
        name: 'Dehiattakandiya',
        districtCode: 'AMP',
        cityName: 'Dehiattakandiya',
        address: '126, Mahaveli Uyana, Dehiattakandiya',
        phoneNumbers: phones('0761413570'),
    },
    {
        name: 'Dehiwela',
        districtCode: 'CMB',
        cityName: 'Dehiwela',
        address: 'No. 209/3 Anagarika Dharmapala Mw, Dehiwala',
        phoneNumbers: phones('0761413200'),
    },
    {
        name: 'Delgoda',
        districtCode: 'GMP',
        cityName: 'Delgoda',
        address: 'No: 250/A/2 Kanduboda, Delgoda',
        phoneNumbers: phones('0763049862', '0112403707'),
    },
    {
        name: 'Deniyaya',
        districtCode: 'MTR',
        cityName: 'Deniyaya',
        address: 'Galdola, Kotapola, Deniyaya',
        phoneNumbers: phones('0742414943', '0412271454'),
    },
    {
        name: 'Digana',
        districtCode: 'KDY',
        cityName: 'Digana',
        address: 'J 2004/17/01, New Town, Digana, Rajawella',
        phoneNumbers: phones('0769031684', '0812400045'),
    },
    {
        name: 'Ehaliyagoda',
        districtCode: 'RTN',
        cityName: 'Eheliyagoda', // matches existing DB city name from FED seeder
        address: 'No: 481, Rajamha Vihara Mawatha, Moragala, Eheliyagoda',
        phoneNumbers: phones('0768764884', '0362260611'),
    },
    {
        name: 'Embilipitiya - Fulfilment',
        districtCode: 'RTN',
        cityName: 'Embilipitiya',
        address: 'No: 583/1 Halmillakatiya, Thunkama',
        phoneNumbers: phones('0766471887', '0472230944'),
    },
    {
        name: 'Galgamuwa',
        districtCode: 'KRG',
        cityName: 'Galgamuwa',
        address: 'No. 162, Kurunegala Road, Galgamuwa',
        phoneNumbers: phones('0742141342'),
    },
    {
        name: 'Galle',
        districtCode: 'GLL',
        cityName: 'Galle Town',
        address: 'Udugama Road, Bataduwa (Electricity Board opposite)',
        phoneNumbers: phones('0761413469', '0912229010'),
    },
    {
        name: 'Gampaha',
        districtCode: 'GMP',
        cityName: 'Gampaha',
        address: 'Kandy Road, Kalagedihena',
        phoneNumbers: phones('0742952822', '0332052454'),
    },
    {
        name: 'Gampaha Fulfillment',
        districtCode: 'GMP',
        cityName: 'Yakkala', // matches existing DB city name from FED seeder
        address: '56/C Galthotamulla, Yakkala',
        phoneNumbers: phones('0760676004', '0332229614'),
    },
    {
        name: 'Gampola',
        districtCode: 'KDY',
        cityName: 'Gampola',
        address: 'B/93 Nawalapitiya Road, Mariyawatha, Gampola',
        phoneNumbers: phones('0765873412', '0812356065'),
    },
    {
        name: 'Hatton',
        districtCode: 'NWE',
        cityName: 'Hatton',
        address: '83, Hatton House Road, Hatton',
        phoneNumbers: phones('0761435783', '0512225628'),
    },
    {
        name: 'Hingurakgoda',
        districtCode: 'POL',
        cityName: 'Hingurakgoda',
        address: '131, Marasingha Wattha, Hingurakgoda',
        phoneNumbers: phones('0761439489', '0272226200'),
    },
    {
        name: 'Horana',
        districtCode: 'KLT',
        cityName: 'Horana',
        address: 'No. 321 Rigame Bandara Mawatha, Rigama, Bandaragama',
        phoneNumbers: phones('0761147609', '0342261399'),
    },
    {
        name: 'Ja-Ela',
        districtCode: 'GMP',
        cityName: 'Ja-Ela',
        address: 'No: 291/B Negombo Rd, Tudella, Ja-Ela',
        phoneNumbers: phones('0766434153', '0112950623'),
    },
    {
        name: 'Jaffna',
        districtCode: 'JFN',
        cityName: 'Jaffna Town',
        address: 'No: 83, College Road, Jaffna',
        phoneNumbers: phones('0764407846', '0212217555'),
    },
    {
        name: 'Jaffna - Fulfilment',
        districtCode: 'JFN',
        cityName: 'Jaffna Town',
        address: 'No. 268, Main Street, Jaffna',
        phoneNumbers: phones('0761414125', '0212222493'),
    },
    {
        name: 'Kadawatha',
        districtCode: 'GMP',
        cityName: 'Kadawatha',
        address: 'No: 26/4 Andrew Lane, Kadawatha',
        phoneNumbers: phones('0770435643', '0112927348'),
    },
    {
        name: 'Kaduwela',
        districtCode: 'CMB',
        cityName: 'Kaduwela',
        address: 'No: 383/1/1, Kothalawala, Kaduwela',
        phoneNumbers: phones('0743342160', '0112159727'),
    },
    {
        name: 'Kaduwela - Fulfilment',
        districtCode: 'CMB',
        cityName: 'Kaduwela',
        address: 'No 181C/1, Pattiyawatta Road, Kothalawala, Kaduwela',
        phoneNumbers: phones('0769658271'),
    },
    {
        name: 'Kalawana',
        districtCode: 'RTN',
        cityName: 'Kalawana',
        address: 'Near the Lahiru Rest, Mathugama Road, Kalawana',
        phoneNumbers: phones('0761498911'),
    },
    {
        name: 'Kalutara',
        districtCode: 'KLT',
        cityName: 'Kalutara Town',
        address: '9/A, Mosque Road, Kaluthara South',
        phoneNumbers: phones('0740693642', '0342230838'),
    },
    {
        name: 'Kandy',
        districtCode: 'KDY',
        cityName: 'Kandy Town',
        address: '161, Katugastota Road, Kandy',
        phoneNumbers: phones('0768704682', '0812227509'),
    },
    {
        name: 'Kandy - Fulfilment',
        districtCode: 'KDY',
        cityName: 'Katugastota',
        address: 'No 18/2/D 01, Gohagoda Rd, Katugastota',
        phoneNumbers: phones('0761413157'),
    },
    {
        name: 'Kanthale',
        districtCode: 'TRC',
        cityName: 'Kanthale',
        address: 'No 47, Janatha Mawatha, Kanthale',
        phoneNumbers: phones('0743262426', '0262234377'),
    },
    {
        name: 'Karawanella',
        districtCode: 'KGL',
        cityName: 'Karawanella',
        address: '667/B, Awissawella Road, Karawanella',
        phoneNumbers: phones('0764185369', '0362265448'),
    },
    {
        name: 'Kebithigollewa',
        districtCode: 'ANP',
        cityName: 'Kebitigollewa', // matches existing DB city name from FED seeder
        address: 'Nilagiri, Vavuniya Rd, Kebithigollewa',
        phoneNumbers: phones('0761414233', '0252298161'),
    },
    {
        name: 'Kegalle',
        districtCode: 'KGL',
        cityName: 'Kegalle Town',
        address: 'Winston Wickramasinghe Mawatha, Kegalle',
        phoneNumbers: phones('0761413512', '0352225161'),
    },
    {
        name: 'Kesbewa',
        districtCode: 'CMB',
        cityName: 'Kesbewa',
        address: 'No 32/A Thoranawila Junction, Bandaragama Road, Makandana, Kesbewa',
        phoneNumbers: phones('0743190978', '0112180453'),
    },
    {
        name: 'Kilinochchi',
        districtCode: 'KLN',
        cityName: 'Kilinochchi',
        address: 'A9 Road, Karadipokku Junction, Kilinochchi',
        phoneNumbers: phones('0761413152', '0212283185'),
    },
    {
        name: 'Kilinochchi - Fulfillment',
        districtCode: 'KLN',
        cityName: 'Kilinochchi',
        address: 'No: 154 Mile Post, Inthupuram, Murukandy, Kilinochchi',
        phoneNumbers: phones('0760130624', '0212285944'),
    },
    {
        name: 'Kirindiwela',
        districtCode: 'GMP',
        cityName: 'Kirindiwela', // matches existing DB city name from FED seeder
        address: '53/A/01, Ihalagama, Kirindiwela',
        phoneNumbers: phones('0743814135'),
    },
    {
        name: 'KMB Galle',
        districtCode: 'GLL',
        cityName: 'Galle Town',
        address: 'Opposite CEB, Udugama Road, Bataduwa, Galle',
        phoneNumbers: phones('0761413499'),
    },
    {
        name: 'Kottawa',
        districtCode: 'CMB',
        cityName: 'Kottawa',
        address: 'Old Road, Kottawa, Pannipitiya',
        phoneNumbers: phones('0769952683', '0112781254'),
    },
    {
        name: 'Kuliyapitiya',
        districtCode: 'KRG',
        cityName: 'Kuliyapitiya',
        address: 'Dalupottha Junction, Halmilla Wawa',
        phoneNumbers: phones('0761413448', '0372282468'),
    },
    {
        name: 'Kurunegala - Fulfillment',
        districtCode: 'KRG',
        cityName: 'Kurunegala Town',
        address: '355 Puttalam Road, Kurunegala',
        phoneNumbers: phones('0778813478', '0372056361'),
    },
    {
        name: 'Kurunegala2',
        districtCode: 'KRG',
        cityName: 'Kurunegala Town',
        address: 'No: 131, Kandy Road, Kurunegala',
        phoneNumbers: phones('0760981840', '0372228929'),
    },
    {
        name: 'Mahiyangana',
        districtCode: 'BDL',
        cityName: 'Mahiyanganaya', // matches existing DB city name from FED seeder
        address: 'Batalayaya, Mahiyangana',
        phoneNumbers: phones('0761413476', '0552257171'),
    },
    {
        name: 'Mannar',
        districtCode: 'MNR',
        cityName: 'Mannar',
        address: 'Sarvodayam Main Street, Pattah, Mannar',
        phoneNumbers: phones('0761413531', '0232250737'),
    },
    {
        name: 'Matale',
        districtCode: 'MTL',
        cityName: 'Matale Town',
        address: 'No: 10 Udupilla, Matale',
        phoneNumbers: phones('0761413429', '0662057216'),
    },
    {
        name: 'Matara',
        districtCode: 'MTR',
        cityName: 'Matara Town',
        address: 'No: 27/D Kumaradasa Mawatha, Matara',
        phoneNumbers: phones('0741760358', '0412220941'),
    },
    {
        name: 'Matara - Fulfillment',
        districtCode: 'MTR',
        cityName: 'Matara Town',
        address: 'Sunanda Rd, Walgama, Matara',
        phoneNumbers: phones('0761413495', '0412236998'),
    },
    {
        name: 'Mathugama',
        districtCode: 'KLT',
        cityName: 'Matugama', // matches existing DB city name from FED seeder
        address: 'No: 41, Baduraliya Road, Agalawaththa',
        phoneNumbers: phones('0760981837', '0342284620'),
    },
    {
        name: 'Mawanella',
        districtCode: 'KGL',
        cityName: 'Mawanella',
        address: 'No: 523/1 Colombo Road, Anwarama, Mawanella',
        phoneNumbers: phones('0761413514', '0352242181'),
    },
    {
        name: 'Mawathagama',
        districtCode: 'KRG',
        cityName: 'Mawathagama',
        address: 'Praveen Holdings, Police Station Road, Mawathagama',
        phoneNumbers: phones('0741413680'),
    },
    {
        name: 'Medawachchiya',
        districtCode: 'ANP',
        cityName: 'Medawachchiya',
        address: 'Kandy Road, Kebithigollewa Junction, Medawachchiya',
        phoneNumbers: phones('0740504876'),
    },
    {
        name: 'Melsiripura',
        districtCode: 'KRG',
        cityName: 'Melsiripura',
        address: 'De Silva Building, Pankadee Waththa, Dambulla Rd, Melsiripura',
        phoneNumbers: phones('0774799114'),
    },
    {
        name: 'Minuwangoda',
        districtCode: 'GMP',
        cityName: 'Minuwangoda',
        address: 'No. 171, Veyangoda Rd, Near the Police Station, Minuwangoda',
        phoneNumbers: phones('0761413537'),
    },
    {
        name: 'Mirigama',
        districtCode: 'GMP',
        cityName: 'Mirigama',
        address: 'No. 18, Danowita Road, Mirigama',
        phoneNumbers: phones('0760981824', '0332275707'),
    },
    {
        name: 'Monaragala',
        districtCode: 'MNG',
        cityName: 'Monaragala Town',
        address: 'No: 14 Mile Post, Kumbukkana, Monaragala',
        phoneNumbers: phones('0774387539', '0552276861'),
    },
    {
        name: 'Mullaitivu',
        districtCode: 'MUL',
        cityName: 'Mulativu Town', // matches existing DB city name from FED seeder
        address: 'Thannirootu West, Mulliyawalai, Mullaitivu',
        phoneNumbers: phones('0742447246', '0212290322'),
    },
    {
        name: 'Mullaitivu - Fulfillment',
        districtCode: 'MUL',
        cityName: 'Mulativu Town',
        address: 'Thannirootu West, Mulliyawalai, Mullaitivu',
        phoneNumbers: phones('0761413568', '0212061232'),
    },
    {
        name: 'Narammala',
        districtCode: 'KRG',
        cityName: 'Narammala',
        address: 'Kuliyapitiya Rd, Narammala',
        phoneNumbers: phones('0372248280'), // only Contact No 2 provided
    },
    {
        name: 'Nawalapitiya',
        districtCode: 'KDY',
        cityName: 'Nawalapitiya Town',
        address: '230, Ambagamuwa Road, Nawalapitiya',
        phoneNumbers: phones('0761435272'),
    },
    {
        name: 'Negambo',
        districtCode: 'GMP',
        cityName: 'Negombo', // matches existing DB city name from FED seeder
        address: 'No: 1061/1 Aluthpuruwa, Pitipana, Negombo',
        phoneNumbers: phones('0773532841', '0312223614'),
    },
    {
        name: 'Negambo - Fulfilment',
        districtCode: 'GMP',
        cityName: 'Negombo',
        address: 'Baseline Road, Negombo',
        phoneNumbers: phones('0761435821'),
    },
    {
        name: 'Neluwa',
        districtCode: 'GLL',
        cityName: 'Neluwa',
        address: '1st Floor, Medagama, Morawaka Road, Neluwa',
        phoneNumbers: phones('0769642406', '0912285551'),
    },
    {
        name: 'Nikaweratiya',
        districtCode: 'KRG',
        cityName: 'Nikaweratiya',
        address: 'Mahawa Road, Abalagodayagama, Nikaweratiya',
        phoneNumbers: phones('0766461413'),
    },
    {
        name: 'Nuwaraeliya',
        districtCode: 'NWE',
        cityName: 'Nuwara Eliya Town',
        address: 'No: 10/1 Deniya Idama, Meepilimana, Nuwara Eliya',
        phoneNumbers: phones('0769776135', '0522237424'),
    },
    {
        name: 'Padukka',
        districtCode: 'CMB',
        cityName: 'Padukka',
        address: 'No: 183 Diyanwela, Padukka',
        phoneNumbers: phones('0769291756', '0112090838'),
    },
    {
        name: 'Panadura',
        districtCode: 'KLT',
        cityName: 'Panadura',
        address: 'No: 26/1A Ataba Goda, Janajaya Mawatha, Panadura',
        phoneNumbers: phones('0764775669', '0382236996'),
    },
    {
        name: 'Pelmadulla',
        districtCode: 'RTN',
        cityName: 'Pelmadulla',
        address: 'CND Plastic Center Uda Mahala, Hallinna Handiya, Ampitithanna, Opanayaka',
        phoneNumbers: phones('0761548021', '0452276414'),
    },
    {
        name: 'Peradeniya',
        districtCode: 'KDY',
        cityName: 'Peradeniya',
        address: 'No. 326, Colombo Road, Peradeniya',
        phoneNumbers: phones('0769401796', '0812494969'),
    },
    {
        name: 'Polonnaruwa',
        districtCode: 'POL',
        cityName: 'Polonnaruwa Town',
        address: 'No: 359/1/A Second Panel Road, Kaduruwela, Polonnaruwa',
        phoneNumbers: phones('0761413478', '0272226200'),
    },
    {
        name: 'Puttalam',
        districtCode: 'PUT',
        cityName: 'Puttalam Town',
        address: 'No. 83 Anuradhapura Road, Puttalam',
        phoneNumbers: phones('0760734098', '0322050726'),
    },
    {
        name: 'Puttalam - Fulfilment',
        districtCode: 'PUT',
        cityName: 'Puttalam Town',
        address: 'Anuradhapura Rd, Puttalam',
        phoneNumbers: phones('0740943066'),
    },
    {
        name: 'Ratmalana',
        districtCode: 'CMB',
        cityName: 'Ratmalana', // matches existing DB city name from FED seeder
        address: 'No. 62/11, Alwis Place, Galle Road, Kaldemulla, Moratuwa',
        phoneNumbers: phones('0761413190', '0112052769'),
    },
    {
        name: 'Ratnapura',
        districtCode: 'RTN',
        cityName: 'Ratnapura Town',
        address: 'No 17/D, Rathnajothi Mw, Rathnapura',
        phoneNumbers: phones('0761413508', '0452230585'),
    },
    {
        name: 'Rikillagaskada',
        districtCode: 'NWE',
        cityName: 'Rikillagaskada',
        address: 'No: 203/1 Pasmatiya Road, Rikillagaskada',
        phoneNumbers: phones('0778852139', '0812054147'),
    },
    {
        name: 'Suburbs',
        districtCode: 'CMB',
        cityName: 'Nugegoda',
        address: '62/8, Thalapathpitiya Road, Udahamulla, Nugegoda',
        phoneNumbers: phones('0761413546', '0112773983'),
    },
    {
        name: 'Suburbs - Fulfillment',
        districtCode: 'CMB',
        cityName: 'Rajagiriya',
        address: '456/2 Kalapaluwawa, Rajagiriya',
        phoneNumbers: phones('0761413502'),
    },
    {
        name: 'Thambuththegama',
        districtCode: 'ANP',
        cityName: 'Thambuttegama', // matches existing DB city name from FED seeder
        address: 'No 278, opposite Police Station, Thambuttegama',
        phoneNumbers: phones('0761414232', '0252278100'),
    },
    {
        name: 'Thissamaharama',
        districtCode: 'HBT',
        cityName: 'Tissamaharama', // matches existing DB city name from FED seeder
        address: 'Wellawaya Road, Debarawewa, Tissamaharama',
        phoneNumbers: phones('0769903896', '0472239767'),
    },
    {
        name: 'Trincomalee - Fulfillment',
        districtCode: 'TRC',
        cityName: 'Trincomalee Town',
        address: 'No: 231/A 5th Mile Post, Kandy Road, Trincomalee',
        phoneNumbers: phones('0741523695', '0262054144'),
    },
    {
        name: 'Vavuniya',
        districtCode: 'VAV',
        cityName: 'Vavuniya Town',
        address: 'Sarvodaya, Kandy Rd, Moonrumurippu, Vavuniya',
        phoneNumbers: phones('0761413175', '0242224244'),
    },
    {
        name: 'Vavuniya - Fulfilment',
        districtCode: 'VAV',
        cityName: 'Vavuniya Town',
        address: 'No 111, School Road, Pandarikulam, Vavuniya',
        phoneNumbers: phones('0761424195', '0242220566'),
    },
    {
        name: 'Walapane',
        districtCode: 'NWE',
        cityName: 'Walapane',
        address: 'Nawanagaraya, Wathumulla, Walapane',
        phoneNumbers: phones('0761413504'),
    },
    {
        name: 'Wariyapola',
        districtCode: 'KRG',
        cityName: 'Wariyapola',
        address: 'Puttalam Road, Wariyapola',
        phoneNumbers: phones('0760961197', '0372056361'),
    },
    {
        name: 'Wattala',
        districtCode: 'GMP',
        cityName: 'Wattala', // matches existing DB city name from FED seeder
        address: 'No. 38 Dankanatta Road, Mabola, Wattala',
        phoneNumbers: phones('0761413432', '0112941179'),
    },
    {
        name: 'Wattala - Fulfillment',
        districtCode: 'GMP',
        cityName: 'Wattala',
        address: '421/1 Akbar Town, Endaramulla, Wattala',
        phoneNumbers: phones('0772653751', '0112945484'),
    },
    {
        name: 'Weeraketiya',
        districtCode: 'HBT',
        cityName: 'Weeraketiya',
        address: 'Walasmulla Para, Weeraketiya',
        phoneNumbers: phones('0772936604', '0472246595'),
    },
    {
        name: 'Welimada',
        districtCode: 'BDL',
        cityName: 'Welimada',
        address: '107, Badulla Road, Welimada',
        phoneNumbers: phones('0761413116'),
    },
    {
        name: 'Wellawaya',
        districtCode: 'MNG',
        cityName: 'Wellawaya',
        address: 'Monaragala Road, Buttala',
        phoneNumbers: phones('0772937230', '0552273776'),
    },
    {
        name: 'Wennappuwa',
        districtCode: 'PUT',
        cityName: 'Wennappuwa',
        address: 'No: 390/4 Sirimedura Road, Katuneriya',
        phoneNumbers: phones('0772645639', '0312256844'),
    },
];

async function seedKoombiyoPickupPoints() {
    console.log('\n🚚 Seeding Koombiyo Delivery Pickup Points...\n');
    console.log('='.repeat(60));

    try {
        // Step 1: Load all districts into a map (code → id)
        console.log('📍 Loading districts...');
        const districtRecords = await prisma.district.findMany({
            select: { id: true, code: true, name: true },
        });
        const districtMap = new Map(districtRecords.map((d) => [d.code, d]));
        console.log(`   Loaded ${districtMap.size} districts\n`);

        // Step 2: Ensure all required cities exist (upsert — safe to run multiple times)
        console.log('🏙️  Upserting cities...');
        let citiesProcessed = 0;
        const uniqueCities = new Map<string, string>(); // "districtCode:cityName" → districtCode

        for (const branch of BRANCHES) {
            const key = `${branch.districtCode}:${branch.cityName}`;
            if (!uniqueCities.has(key)) {
                uniqueCities.set(key, branch.districtCode);
            }
        }

        for (const [key, districtCode] of uniqueCities) {
            const cityName = key.split(':').slice(1).join(':');
            const district = districtMap.get(districtCode);
            if (!district) {
                throw new Error(`District not found for code: ${districtCode}`);
            }
            await prisma.city.upsert({
                where: { districtId_name: { districtId: district.id, name: cityName } },
                update: {},
                create: { name: cityName, districtId: district.id },
            });
            citiesProcessed++;
        }
        console.log(`   Processed ${citiesProcessed} unique cities\n`);

        // Step 3: Load all cities into a lookup map
        const cityRecords = await prisma.city.findMany({
            select: { id: true, name: true, districtId: true },
        });
        // key: "districtId:cityName" → cityId
        const cityMap = new Map(cityRecords.map((c) => [`${c.districtId}:${c.name}`, c.id]));

        // Step 4: Upsert all Koombiyo pickup points
        console.log('📦 Upserting Koombiyo pickup points...');
        let upserted = 0;
        const errors: string[] = [];

        for (const branch of BRANCHES) {
            const district = districtMap.get(branch.districtCode);
            if (!district) {
                errors.push(`District not found: ${branch.districtCode} (branch: ${branch.name})`);
                continue;
            }
            const cityId = cityMap.get(`${district.id}:${branch.cityName}`);
            if (!cityId) {
                errors.push(
                    `City not found: "${branch.cityName}" in district "${district.name}" (branch: ${branch.name})`,
                );
                continue;
            }

            const isActive = branch.isActive !== false; // default true unless explicitly false

            await prisma.koombiyoPickupPoint.upsert({
                where: { name: branch.name },
                update: {
                    address: branch.address,
                    phoneNumbers: branch.phoneNumbers,
                    googleMapsUrl: null,
                    weekdayHours: '8:30 AM - 5:30 PM',
                    saturdayHours: '8:30 AM - 1:30 PM',
                    isActive,
                    districtId: district.id,
                    cityId,
                },
                create: {
                    name: branch.name,
                    address: branch.address,
                    phoneNumbers: branch.phoneNumbers,
                    googleMapsUrl: null,
                    weekdayHours: '8:30 AM - 5:30 PM',
                    saturdayHours: '8:30 AM - 1:30 PM',
                    isActive,
                    districtId: district.id,
                    cityId,
                },
            });
            upserted++;
            const flag = isActive ? '✅' : '⚠️ (inactive)';
            console.log(`   ${flag} ${branch.name}`);
        }

        // Report errors
        if (errors.length > 0) {
            console.log('\n⚠️  Errors:');
            errors.forEach((e) => console.log(`   ❌ ${e}`));
        }

        // Summary
        const inactiveCount = BRANCHES.filter((b) => b.isActive === false).length;
        console.log('\n' + '='.repeat(60));
        console.log('📊 SEED SUMMARY');
        console.log('='.repeat(60));
        console.log(`   Total branches: ${upserted} / ${BRANCHES.length}`);
        console.log(`   Active: ${upserted - inactiveCount}`);
        console.log(`   Inactive: ${inactiveCount}`);
        if (errors.length > 0) console.log(`   Errors: ${errors.length}`);
        console.log('='.repeat(60));
        console.log('\n✅ Koombiyo pickup point seed completed!\n');
    } catch (error) {
        console.error('❌ Error seeding Koombiyo pickup points:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

seedKoombiyoPickupPoints().catch((e) => {
    console.error(e);
    process.exit(1);
});
