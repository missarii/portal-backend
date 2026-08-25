import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const brands = [
    "3M", "Acer", "Acuvue", "Adidas", "Aeropostale", "Akbar", "Alcatel", "Aldo",
    "Allen Solly", "Amazon Basics", "Ambewela", "Ambi Pur", "AMD", "American Tourister",
    "Anchor", "Anker", "Apple", "Ariel", "Arrow", "Asics", "Asus", "Atlas",
    "Atlas Axillia", "Audio-Technica", "Aviator", "Avon", "Axe", "Baby Cheramy",
    "Bajaj", "Balea", "Barbie", "Barefoot", "Barilla", "Bata", "Beko", "Belkin",
    "BenQ", "Berger", "Bic", "Bioderma", "Bionaire", "Bissell", "Black+Decker",
    "Blue Star", "Boat", "Bosch", "Bose", "Braun", "Brother", "Bugaboo", "Butterfly",
    "Calvin Klein", "Camel", "Canon", "Carnage", "Carrier", "Casio", "Castrol",
    "Cetaphil", "Champion", "Chanel", "Chicco", "Cif", "Cisco", "Citizen", "Clarins",
    "Clinique", "Clogard", "Close-Up", "Coca-Cola", "Colgate", "Coloressence",
    "Comfort", "Converse", "Corelle", "Coty", "Cotton Collection", "Crayola",
    "Crocs", "Cuisinart", "Dabur", "Daewoo", "Daikin", "Daily", "Dandex", "Danone",
    "Decathlon", "Del Monte", "Dell", "Dermalogica", "Dettol", "Dilmah", "Dior",
    "Diva", "Domestos", "Dove", "Dr. Martens", "Dulux", "Duracell", "Durex",
    "Duroflex", "Dyson", "Electrolux", "Elephant House", "Energizer", "Epson",
    "Estée Lauder", "Eva", "Evian", "Excelcium", "Fair & Lovely", "Fairy",
    "Fastrack", "Febreze", "Fila", "Finish", "Fisher-Price", "Fitbit", "Fossil",
    "Fujifilm", "Gap", "Garmin", "Garnier", "GE", "Generic", "Gillette", "Giordano", "Glade",
    "Godrej", "GoPro", "Grohe", "Gucci", "H&M", "Hanes", "Harpic", "Harischandra",
    "Hasbro", "Havaianas", "Havells", "Head & Shoulders", "Heinz", "Herbalife",
    "Hewlett-Packard", "Highland", "Himalaya", "Hitachi", "Hoover", "Horlicks",
    "Hot Wheels", "HP", "Huggies", "Huawei", "Hush Puppies", "Ikea", "Intel",
    "Jabra", "Jack & Jones", "JBL", "John Players", "Johnson & Johnson",
    "Johnson’s Baby", "JVC", "Kellogg’s", "Kenwood", "Kingston", "Kist",
    "KitchenAid", "Knorr", "Kodak", "Konica Minolta", "Kotmale", "Krest",
    "Kumarika", "L’Oréal", "Lacoste", "Lakme", "Lankasoy", "Lego", "Lenovo",
    "Levis", "LG", "Liberty", "Lifebuoy", "Link", "Lion", "Lipton", "Little Lion",
    "Lock & Lock", "Logitech", "Louis Philippe", "Lux", "Lysol", "MAC", "Maggi",
    "Maliban", "Maltesers", "Mango", "Marmite", "Marshall", "Mattel", "Max Factor",
    "Maybelline", "MD", "Medela", "Medimix", "Meiji", "Michelin", "Microsoft",
    "Milo", "Milton", "Mitsubishi", "Motorola", "Mr. Clean", "Munchee",
    "Mysore Sandal", "Nescafé", "Nestlé", "Nestomalt", "Neutrogena", "New Balance",
    "Nike", "Nikon", "Nintendo", "Nippon Paint", "Nivea", "Nivaran", "Nokia",
    "Nutriline", "Olay", "Olympus", "OnePlus", "Oppo", "Oral-B", "Oriflame",
    "Oster", "Oxo", "Pampers", "Panasonic", "Pantene", "Parker", "Parle", "Pears",
    "Pepsi", "Perfetti", "Persil", "Peter England", "Philips", "Pilot", "Pigeon",
    "Playskool", "Pledge", "Polaroid", "Ponds", "Prestige", "Prima", "Pringles",
    "ProMate", "Puma", "Pyrex", "Raid", "Raigam", "Raymond", "Razer", "Realme",
    "Rebecca Lee", "Red Label", "Reebok", "Revlon", "Rexona", "Richlife",
    "Ritzbury", "Rolex", "Rupa", "Safe Guard", "Samaposha", "Samsung", "SanDisk",
    "Saniflow", "Savlon", "Scotch", "Scotch-Brite", "Seagate", "Sennheiser",
    "Serta", "Sharp", "Shell", "Sherwin-Williams", "Siddhalepa", "Siemens",
    "Signal", "Signature", "Sketchers", "Snickers", "Sony", "Spa Ceylon",
    "Speedlink", "Staedtler", "Stanley", "Sunlight", "Sunrich", "Sunsilk",
    "Surf Excel", "Swarovski", "Symphony", "Tag Heuer", "Tata", "Tefal", "Tetos",
    "The Body Shop", "Thomson", "Tiara", "Tide", "Timex", "Titan", "Tommy Hilfiger",
    "Toshiba", "Touch", "TP-Link", "Tresemme", "Tropicana", "Tupperware",
    "U.S. Polo Assn.", "Under Armour", "Usha", "Uswatte", "Van Heusen", "Vanish",
    "Vans", "Vaseline", "Vedix", "Veet", "Velvet", "Victoria’s Secret", "Vicks",
    "Vim", "Vivo", "Vivya", "Voodoo", "Voltas", "Walkers", "Watawala", "Wella",
    "Western Digital", "Westinghouse", "Whirlpool", "Whisper", "Wijaya",
    "Wildcraft", "Wilson", "Woodland", "Xiaomi", "Yale", "Yamaha", "Yonex", "Zara",
    "Zebronics", "Zenith", "Zodiac", "Zojirushi"
];

async function seedBrands() {
    console.log('Seeding brands...');
    for (const brandName of brands) {
        await prisma.brand.upsert({
            where: { name: brandName },
            update: {},
            create: {
                name: brandName,
            },
        });
    }
    console.log('Seeding brands completed.');
}

async function main() {
    try {
        await seedBrands();
    } catch (error) {
        console.error('Error seeding brands:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main();