import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Utility to generate URL-friendly slug from category name
 */
function generateSlug(name: string, parentSlug?: string): string {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
        .replace(/\s+/g, '-') // Replace spaces with hyphens
        .replace(/-+/g, '-') // Replace multiple hyphens with single
        .trim();

    return parentSlug ? `${parentSlug}-${slug}` : slug;
}

/**
 * Category data structure
 */
interface CategoryData {
    name: string;
    children?: CategoryData[];
}

/**
 * Complete category hierarchy
 */
const categoryData: CategoryData[] = [
    {
        name: 'Electronic Devices',
        children: [
            {
                name: 'Mobiles & Tablets',
                children: [
                    { name: 'Smart Phones' },
                    { name: 'Feature Phones' },
                    { name: 'Tablets' },
                ],
            },
            {
                name: 'Laptops & Desktops',
                children: [
                    { name: 'Laptops & Notebooks' },
                    { name: 'MacBook' },
                    { name: 'Gaming Laptops' },
                    { name: 'Gaming Desktops' },
                    { name: 'All In One' },
                ],
            },
            {
                name: 'Gaming Consoles',
                children: [
                    { name: 'PlayStation Consoles' },
                    { name: 'Xbox Consoles' },
                    { name: 'Nintendo Consoles' },
                    { name: 'VR Consoles' },
                    { name: 'Other Gaming Consoles' },
                ],
            },
            {
                name: 'Monitors & Printers',
                children: [
                    { name: 'Monitors' },
                    { name: 'Printers' },
                ],
            },
            {
                name: 'Cameras',
                children: [
                    { name: 'DSLR' },
                    { name: 'Point & Shoot' },
                    { name: 'Action Cameras' },
                    { name: 'Security Cameras' },
                    { name: 'Car Cameras' },
                    { name: 'Baby & Pet Cameras' },
                ],
            },
            {
                name: 'Video Devices',
                children: [
                    // Hidden — current delivery partner does not deliver these:
                    // { name: 'QLED Televisions' },
                    // { name: 'OLED Televisions' },
                    // { name: 'LED Televisions' },
                    { name: 'Projectors' },
                    { name: 'Media Players & Streaming Devices' },
                    { name: 'Blu Ray & DVD Players' },
                ],
            },
            {
                name: 'Audio Devices',
                children: [
                    { name: 'Headphones & Earbuds' },
                    { name: 'Home Entertainment' },
                    { name: 'Soundbars' },
                    { name: 'Speakers' },
                    { name: 'Amplifiers & Receivers' },
                    { name: 'Portable Players' },
                    { name: 'Professional Audio Equipment' },
                ],
            },
        ],
    },
    {
        name: 'Electronic Accessories',
        children: [
            {
                name: 'Mobile & Tablet Accessories',
                children: [
                    { name: 'Cases & Covers' },
                    { name: 'Chargers & Cables' },
                    { name: 'Power Banks & Batteries' },
                    { name: 'Mounts & Stands' },
                    { name: 'Keyboards & Pens' },
                ],
            },
            {
                name: 'Audio Accessories',
                children: [
                    { name: 'Headphone Accessories' },
                    { name: 'Hearing Aids & Accessories' },
                    { name: 'Microphones & Accessories' },
                    { name: 'Amplifier & Receiver Accessories' },
                    { name: 'Cables & Connectors' },
                    { name: 'Acoustic Treatment' },
                    { name: 'Storage, Organization & Maintenance' },
                ],
            },
            {
                name: 'TV Accessories',
                children: [
                    { name: 'Receivers & Remote Controls' },
                    { name: 'Mounts, Stands & Protectors' },
                    { name: 'TV Antennas & Tuners' },
                ],
            },
            {
                name: 'Smartwatches & Wearable',
                children: [
                    { name: 'Smartwatches & Fitness Trackers' },
                    { name: 'Health & Wellness Wearables' },
                    { name: 'VR & AR Headsets' },
                    { name: 'Smart Glasses' },
                    { name: 'Kids & Pets Trackers' },
                    { name: 'Smart Rings & Payment Bands' },
                    { name: 'Wearable Accessories' },
                ],
            },
            {
                name: 'Gaming Accessories',
                children: [
                    { name: 'PlayStation Controllers' },
                    { name: 'Xbox Controllers' },
                    { name: 'Other Gaming Controllers' },
                    { name: 'Other Gaming Accessories' },
                ],
            },
            {
                name: 'Printer Accessories',
                children: [
                    { name: 'Toner Cartridges' },
                    { name: 'Ink Cartridges' },
                    { name: 'Ink Bottles' },
                    { name: 'Printer Parts' },
                ],
            },
            {
                name: 'Camera Accessories',
                children: [
                    { name: 'Lenses' },
                    { name: 'Tripods & Monopods' },
                    { name: 'Camera Cases, Covers & Bags' },
                    { name: 'Lighting & Studio Equipment' },
                    { name: 'Batteries' },
                ],
            },
            {
                name: 'Computer Accessories',
                children: [
                    { name: 'Keyboards' },
                    { name: 'Mice' },
                    { name: 'Mouse Pads' },
                    { name: 'Hubs, Docks & Adapters' },
                    { name: 'Monitor & Display Accessories' },
                    { name: 'UPS & Laptop Power' },
                    { name: 'Laptop Accessories' },
                    { name: 'Cables & Connectors' },
                    { name: 'Other Computer Accessories' },
                ],
            },
            {
                name: 'Storage',
                children: [
                    { name: 'External Hard Drives' },
                    { name: 'Internal Hard Drives' },
                    { name: 'Flash Drives' },
                    { name: 'Memory Cards' },
                ],
            },
            {
                name: 'Computer Components',
                children: [
                    { name: 'Graphic Cards' },
                    { name: 'Desktop Casings' },
                    { name: 'Motherboards' },
                    { name: 'Fans & Heatsinks' },
                    { name: 'Processors' },
                    { name: 'Network Interface Cards' },
                ],
            },
            {
                name: 'Networking Equipments',
                children: [
                    { name: 'Routers' },
                    { name: 'Extenders' },
                    { name: 'Access Points' },
                    { name: 'Switches' },
                    { name: 'Network Cables' },
                ],
            },
            {
                name: 'Smart Gadgets',
                children: [
                    { name: 'Smart Home' },
                    { name: 'Smart Lighting' },
                    { name: 'Smart Security' },
                    { name: 'Smart Speakers' },
                    { name: 'Smart Plugs & Outlets' },
                    { name: 'Smart Locks & Doorbells' },
                ],
            },
            {
                name: 'Electronic Tools',
                children: [
                    { name: 'Soldering Kits' },
                    { name: 'Multimeters' },
                    { name: 'Screwdrivers & Tool Kits' },
                    { name: 'Wire Strippers & Crimpers' },
                    { name: 'Measuring Tools' },
                ],
            },
            {
                name: 'Power & Electrical',
                children: [
                    { name: 'Extension Cords & Power Strips' },
                    { name: 'Surge Protectors' },
                    { name: 'Voltage Stabilizers & Regulators' },
                    { name: 'Adapters & Converters' },
                    { name: 'Travel Adapters & Universal Plugs' },
                    { name: 'Timer Switches & Outlets' },
                    { name: 'Wire & Cable Management' },
                ],
            },
        ],
    },
    {
        name: 'Fashion',
        children: [
            {
                name: "Men's Clothing",
                children: [
                    { name: 'Ethnic & Traditional Wear' },
                    { name: 'Shirts' },
                    { name: 'T-Shirts & Polos' },
                    { name: 'Jeans & Trousers' },
                    { name: 'Shorts' },
                    { name: 'Activewear & Swimwear' },
                    { name: 'Underwear & Socks' },
                    { name: 'Suits & Blazers' },
                    { name: 'Winter Wear' },
                ],
            },
            {
                name: "Women's Clothing",
                children: [
                    { name: 'Ethnic & Traditional Wear' },
                    { name: 'Tops & T-Shirts' },
                    { name: 'Dresses' },
                    { name: 'Jackets & Coats' },
                    { name: 'Jeans & Pants' },
                    { name: 'Leggings & Jeggings' },
                    { name: 'Shorts & Skirts' },
                    { name: 'Activewear & Swimwear' },
                    { name: 'Bras' },
                    { name: 'Panties' },
                    { name: 'Lingerie Sets' },
                    { name: 'Shapewear' },
                    { name: 'Sleepwear & Loungewear' },
                    { name: 'Maternity Wear' },
                ],
            },
            {
                name: "Men's Shoes",
                children: [
                    { name: 'Casual Shoes' },
                    { name: 'Formal Shoes' },
                    { name: 'Boots' },
                    { name: 'Sneakers' },
                    { name: 'Athletic Shoes' },
                    { name: 'Slippers' },
                    { name: 'Flip Flops' },
                ],
            },
            {
                name: "Women's Shoes",
                children: [
                    { name: 'Casual Shoes' },
                    { name: 'Heels' },
                    { name: 'Sandals' },
                    { name: 'Boots' },
                    { name: 'Sneakers' },
                    { name: 'Athletic Shoes' },
                    { name: 'Slippers' },
                    { name: 'Flip Flops' },
                ],
            },
            {
                name: 'Bags & Luggage',
                children: [
                    { name: 'Backpacks' },
                    { name: 'Luggage' },
                    { name: 'Duffel Bags' },
                    { name: 'Briefcases' },
                    { name: 'Laptop Bags & Sleeves' },
                    { name: 'Tote Bags' },
                    { name: 'Handbags & Shoulder Bags' },
                    { name: 'Crossbody & Messenger Bags' },
                    { name: 'Waist Bags & Fanny Packs' },
                    { name: 'Clutches & Evening Bags' },
                    { name: 'Cosmetic & Makeup Bags' },
                    { name: 'Other Bags & Accessories' },
                ],
            },
            {
                name: 'Watches',
                children: [
                    { name: "Men's Watches" },
                    { name: "Women's Watches" },
                    { name: "Kids' Watches" },
                    { name: 'Watch Accessories' },
                ],
            },
            {
                name: 'Eyewear',
                children: [
                    { name: 'Eyeglasses' },
                    { name: 'Sunglasses' },
                    { name: 'Frames' },
                    { name: 'Reading Glasses' },
                    { name: 'Contact Lenses' },
                    { name: 'Kids Eyewear' },
                    { name: 'Safety & Sports Glasses' },
                    { name: 'Eyewear Accessories' },
                ],
            },
            {
                name: 'Fashion Accessories',
                children: [
                    { name: 'Wallets & Cardholders' },
                    { name: 'Belts' },
                    { name: 'Ties & Bow Ties' },
                    { name: 'Hats & Caps' },
                    { name: 'Cufflinks & Tie Clips' },
                    { name: 'Socks & Hosiery' },
                    { name: 'Pocket Squares' },
                    { name: 'Jewellery' },
                    { name: 'Scarves & Wraps' },
                    { name: 'Hair Accessories' },
                    { name: 'Other Fashion Accessories' },
                ],
            },
        ],
    },
    {
        name: 'Food & Groceries',
        children: [
            {
                name: 'Food Staples',
                children: [
                    { name: 'Rice' },
                    { name: 'Grains, Beans & Pulses' },
                    { name: 'Flour' },
                    { name: 'Cooking Oils' },
                    { name: 'Spices & Herbs' },
                    { name: 'Salt & Sugar' },
                    { name: 'Vinegar' },
                    { name: 'Ghee & Butter' },
                    { name: 'Cheese' },
                    { name: 'Baking Supplies' },
                ],
            },
            {
                name: 'Beverages',
                children: [
                    { name: 'Tea' },
                    { name: 'Coffee' },
                    { name: 'Chocolate Drinks' },
                    { name: 'Fruit Juices' },
                    { name: 'Soft Drinks' },
                    { name: 'Energy Drinks' },
                    { name: 'Milk Powder' },
                    { name: 'UHT Milk' },
                    { name: 'Powdered Drink Mixes' },
                    { name: 'Flavoring Syrups' },
                    { name: 'Herbal & Ayurvedic Drinks' },
                    { name: 'Protein & Fitness Drinks' },
                ],
            },
            {
                name: 'Canned & Jarred Goods',
                children: [
                    { name: 'Fish' },
                    { name: 'Fruits & Vegetables' },
                    { name: 'Pickles' },
                    { name: 'Sauces & Condiments' },
                ],
            },
            {
                name: 'Instant & Ready to Eat',
                children: [
                    { name: 'Noodles' },
                    { name: 'Soup' },
                    { name: 'Pasta' },
                    { name: 'Ready to Eat Meals' },
                ],
            },
            {
                name: 'Biscuits & Breakfast',
                children: [
                    { name: 'Biscuits & Cookies' },
                    { name: 'Breakfast Cereals' },
                    { name: 'Cake' },
                    { name: 'Oatmeal' },
                    { name: 'Honey' },
                    { name: 'Jams & Spreads' },
                ],
            },
            {
                name: 'Chocolate & Snacks',
                children: [
                    { name: 'Chocolate Bars' },
                    { name: 'Candies & Gum' },
                    { name: 'Local Sweets' },
                    { name: 'Chips' },
                    { name: 'Nuts & Seeds' },
                    { name: 'Popcorn' },
                    { name: 'Papadam' },
                    { name: 'Other Snacks' },
                ],
            },
        ],
    },
    {
        name: 'Health & Beauty',
        children: [
            {
                name: 'Body Care',
                children: [
                    { name: 'Body Oils & Massage Oils' },
                    { name: 'Soaps & Shower Gels' },
                    { name: 'Foot Care' },
                    { name: 'Hair Removal' },
                    { name: 'Hand Care' },
                    { name: 'Body Scrubs' },
                    { name: 'Body Powders' },
                ],
            },
            {
                name: 'Hair Care',
                children: [
                    { name: 'Shampoo & Conditioner' },
                    { name: 'Hair Treatments & Masks' },
                    { name: 'Hair Styling Products' },
                    { name: 'Hair Coloring' },
                    { name: 'Wigs, Hair Extensions & Pads' },
                ],
            },
            {
                name: 'Fragrances',
                children: [
                    { name: 'Men’s Fragrances' },
                    { name: 'Women’s Fragrances' },
                    { name: 'Unisex Fragrances' },
                    { name: 'Travel & Sample Sets' },
                ],
            },
            {
                name: 'Makeup',
                children: [
                    { name: 'Face Makeup' },
                    { name: 'Eye Makeup' },
                    { name: 'Lip Makeup' },
                    { name: 'Nail Care' },
                    { name: 'Makeup Removers' },
                    { name: 'Bags & Organizers' },
                    { name: 'Tools & Accessories' },
                ],
            },
            {
                name: "Men's Grooming",
                children: [
                    { name: 'Shaving & Beard Care' },
                    { name: 'Aftershave & Balms' },
                    { name: 'Grooming Kits & Tools' },
                ],
            },
            {
                name: 'Skin Care',
                children: [
                    { name: 'Cleansers' },
                    { name: 'Toners & Mists' },
                    { name: 'Moisturizers & Creams' },
                    { name: 'Face Scrubs & Exfoliators' },
                    { name: 'Serums & Essences' },
                    { name: 'Eye Care' },
                    { name: 'Face Masks & Packs' },
                    { name: 'Facial Oils' },
                    { name: 'Sunscreen & After Sun' },
                    { name: 'Clinical & Dermatological Care' },
                ],
            },
            {
                name: 'Personal Care',
                children: [
                    { name: 'Oral Care' },
                    { name: 'Deodorants & Body Spray' },
                    { name: 'Feminine Care' },
                    { name: 'Talcum Powder' },
                    { name: 'Sexual Wellness' },
                ],
            },
            {
                name: 'Supplements & Health Foods',
                children: [
                    { name: 'Vitamins & Minerals' },
                    { name: 'Beauty Supplements' },
                    { name: 'Immunity' },
                    { name: 'Sports Nutrition & Protein' },
                    { name: 'Weight Management' },
                    { name: 'Herbal Supplements' },
                ],
            },
            {
                name: 'Health & Medical Accessories',
                children: [
                    { name: 'First Aid & Bandages' },
                    { name: 'Health Monitors & Tests' },
                    { name: 'Mobility & Wheelchairs' },
                    { name: 'Injury Support & Braces' },
                    { name: 'Adult Diapers & Incontinence' },
                    { name: 'Health & Medical Accessories' },
                ],
            },
        ],
    },
    {
        name: 'Baby & Kids',
        children: [
            {
                name: 'Clothing & Shoes',
                children: [
                    { name: 'Newborn (0-6 months)' },
                    { name: 'Infant (6-12 months)' },
                    { name: 'Toddler (1-3 years)' },
                    { name: 'Boys (3+ years)' },
                    { name: 'Girls (3+ years)' },
                    { name: 'Unisex' },
                    { name: 'Baby & Kids Accessories' },
                ],
            },
            {
                name: 'Feeding & Nursing',
                children: [
                    { name: 'Bottles & Accessories' },
                    { name: 'Breastfeeding' },
                    { name: 'High Chairs & Boosters' },
                    { name: 'Utensils & Dishes' },
                ],
            },
            {
                name: 'Baby Food & Formula',
                children: [
                    { name: 'Infant & Toddler Formula' },
                    { name: 'Cereals & Meals' },
                    { name: 'Ready to Feed & Organic' },
                    { name: 'Baby Snacks & Biscuits' },
                ],
            },
            {
                name: 'Diapering & Potty',
                children: [
                    { name: 'Diapers' },
                    { name: 'Wipes & Holders' },
                    { name: 'Diaper Creams & Ointments' },
                    { name: 'Potty Training Seats & Tools' },
                    { name: 'Diapering Essentials' },
                ],
            },
            {
                name: 'Bath & Skin Care',
                children: [
                    { name: 'Baby Wash & Shampoo' },
                    { name: 'Lotions & Creams' },
                    { name: 'Oils & Powders' },
                    { name: 'Bath Toys & Accessories' },
                    { name: 'Bathing Tubs & Seats' },
                    { name: 'Towels & Washcloths' },
                ],
            },
            {
                name: 'Nursery',
                children: [
                    { name: 'Furniture & Bedding' },
                    { name: 'Decor & Lighting' },
                    { name: 'Baby Monitors' },
                    { name: 'Storage & Organization' },
                    { name: 'Playmats & Playards' },
                ],
            },
            {
                name: 'Travel & Safety',
                children: [
                    { name: 'Strollers & Prams' },
                    { name: 'Car Seats & Boosters' },
                    { name: 'Baby Carriers & Wraps' },
                    { name: 'Travel & Safety Accessories' },
                ],
            },
            {
                name: 'Health & Care',
                children: [
                    { name: 'Thermometers & Health Monitors' },
                    { name: 'First Aid Kits' },
                    { name: 'Grooming Kits' },
                    { name: 'Pacifiers & Teethers' },
                    { name: 'Health & Care Accessories' },
                ],
            },
            {
                name: 'Gifts',
                children: [
                    { name: 'Baby Shower & Newborn Gifts' },
                    { name: 'Gifts for Boys & Girls' },
                ],
            },
        ],
    },
    {
        name: 'Appliances',
        children: [
            {
                name: 'Home Appliances',
                children: [
                    { name: 'Washing Machines' },
                    { name: 'Refrigerators' },
                    { name: 'Dryers' },
                    { name: 'Dishwashers' },
                    { name: 'Air Conditioner' },
                    { name: 'Irons' },
                    { name: 'Garment Steamers' },
                    { name: 'Fan' },
                    { name: 'Sewing Machine' },
                    { name: 'Air Cooler' },
                    { name: 'Heaters' },
                    { name: 'Vacuums & Floor Care' },
                ],
            },
            {
                name: 'Kitchen Appliances',
                children: [
                    { name: 'Rice Cooker' },
                    { name: 'Blender' },
                    { name: 'Mixer & Grinder' },
                    { name: 'Electric Kettle' },
                    { name: 'Microwave' },
                    { name: 'Oven' },
                    { name: 'Toasters' },
                    { name: 'Water Dispensers & Purifiers' },
                    { name: 'Juicer & Fruit Extraction' },
                    { name: 'Coffee Machine' },
                    { name: 'Pressure Cookers' },
                    { name: 'Gas Burners' },
                    { name: 'Food Processors' },
                    { name: 'Air Fryers' },
                ],
            },
            {
                name: 'Personal Care Appliances',
                children: [
                    { name: 'Hair Care' },
                    { name: 'Oral Care' },
                    { name: 'Skin Care' },
                    { name: 'Body Care' },
                    { name: "Men's Grooming" },
                ],
            },
        ],
    },
    {
        name: 'Home & Kitchen',
        children: [
            {
                name: 'Bath',
                children: [
                    { name: 'Bath Towels & Mats' },
                    { name: 'Bathrobes & Wraps' },
                    { name: 'Shower Curtains & Liners' },
                    { name: 'Shower Caddies & Organizers' },
                    { name: 'Bathroom Accessories' },
                    { name: 'Bathroom Scales' },
                    { name: 'Plungers & Drain Cleaners' },
                ],
            },
            {
                name: 'Bedding',
                children: [
                    { name: 'Bed Sheets & Sets' },
                    { name: 'Blankets & Throws' },
                    { name: 'Comforters & Quilts' },
                    { name: 'Duvets & Covers' },
                    { name: 'Pillows & Bolsters' },
                    { name: 'Pillowcases & Protectors' },
                    { name: 'Mattress Protectors & Toppers' },
                    { name: 'Mosquito Nets' },
                    { name: 'Bedspreads' },
                ],
            },
            {
                name: 'Décor',
                children: [
                    { name: 'Wall Art & Décor' },
                    { name: 'Clocks' },
                    { name: 'Candles & Holders' },
                    { name: 'Vases & Decorative Bowls' },
                    { name: 'Artificial Flowers & Plants' },
                    { name: 'Figurines & Sculptures' },
                    { name: 'Photo Frames & Albums' },
                    { name: 'Cushions & Cushion Covers' },
                    { name: 'Rugs & Carpets' },
                    { name: 'Curtains & Blinds' },
                    { name: 'Wall Stickers & Decals' },
                ],
            },
            {
                name: 'Furniture',
                children: [
                    { name: 'Bedroom Furniture' },
                    { name: 'Living Room Furniture' },
                    { name: 'Dining Room Furniture' },
                    { name: 'Home Office Furniture' },
                    { name: 'Outdoor Furniture' },
                    { name: "Kids' Furniture" },
                ],
            },
            {
                name: 'Kitchen & Dining',
                children: [
                    { name: 'Cookware' },
                    { name: 'Bakeware' },
                    { name: 'Kitchen Utensils & Tools' },
                    { name: 'Knives & Cutting Boards' },
                    { name: 'Kitchen Storage & Organization' },
                    // Hidden — current delivery partner does not deliver these:
                    // { name: 'Dinnerware & Sets' },
                    // { name: 'Drinkware & Glassware' },
                    { name: 'Kitchen & Table Linen' },
                    { name: 'Coffee & Tea Accessories' },
                    { name: 'Lunch Boxes & Water Bottles' },
                ],
            },
            {
                name: 'Lighting',
                children: [
                    { name: 'Ceiling Lights' },
                    { name: 'Wall Lights & Sconces' },
                    { name: 'Table Lamps & Desk Lamps' },
                    { name: 'Floor Lamps' },
                    { name: 'Outdoor Lighting' },
                    { name: 'Light Bulbs & Tubes' },
                    { name: 'Lamp Shades' },
                    { name: 'Lighting Fixtures & Accessories' },
                ],
            },
            {
                name: 'Laundry & Cleaning',
                children: [
                    { name: 'Laundry Baskets & Hampers' },
                    { name: 'Clotheslines & Drying Racks' },
                    { name: 'Ironing Boards' },
                    { name: 'Cleaning Tools' },
                    { name: 'Cleaning Supplies' },
                ],
            },
            {
                name: 'Tools, Garden & Outdoor',
                children: [
                    { name: 'Hand Tools' },
                    { name: 'Power Tools' },
                    { name: 'Electrical Supplies' },
                    { name: 'Plumbing Supplies' },
                    { name: 'Gardening Tools' },
                    { name: 'Gardening Supplies & Seeds' },
                    { name: 'BBQ Grills & Accessories' },
                    { name: 'Ladders & Step Stools' },
                ],
            },
            {
                name: 'Home Improvement',
                children: [
                    // Hidden — current delivery partner does not deliver this:
                    // { name: 'Paint & Supplies' },
                    { name: 'Hardware & Fasteners' },
                    { name: 'Flooring & Tiling' },
                    { name: 'Wallpapers & Wall Coverings' },
                    { name: 'Doors & Windows Hardware' },
                ],
            },
            {
                name: 'Home Safety & Security',
                children: [
                    { name: 'Fire Extinguishers & Safety Kits' },
                    { name: 'Smoke Detectors & Alarms' },
                    { name: 'Security Systems' },
                    { name: 'First Aid Kits & Emergency Supplies' },
                ],
            },
            {
                name: 'Storage & Organization',
                children: [
                    { name: 'Storage Boxes & Bins' },
                    { name: 'Shelving & Racks' },
                    { name: 'Closet Organizers' },
                    { name: 'Drawer Dividers' },
                    { name: 'Shoe Racks & Organizers' },
                    { name: 'Under Bed Storage' },
                ],
            },
            {
                name: 'Traditional Decor & Kitchenware',
                children: [
                    { name: 'Regional Cookware' },
                    { name: 'Traditional Serving Sets' },
                    { name: 'Cultural Textiles & Decor' },
                ],
            },
            {
                name: 'Festive Decor',
                children: [
                    { name: 'Holiday Decorations' },
                    { name: 'Seasonal Lighting' },
                    { name: 'Party Tableware' },
                ],
            },
        ],
    },
    {
        name: 'Sports & Outdoor',
        children: [
            {
                name: 'Team Sports',
                children: [
                    { name: 'Cricket Equipment' },
                    { name: 'Football Equipment' },
                    { name: 'Volleyball Equipment' },
                    { name: 'Basketball Equipment' },
                    { name: 'Rugby Equipment' },
                    { name: 'Team Apparel & Uniforms' },
                ],
            },
            {
                name: 'Racket Games',
                children: [
                    { name: 'Badminton Equipment' },
                    { name: 'Tennis Equipment' },
                    { name: 'Squash Equipment' },
                    { name: 'Table Tennis Equipment' },
                    { name: 'Racket Apparel & Bags' },
                ],
            },
            {
                name: 'Water Sports',
                children: [
                    { name: 'Swimming Apparel & Goggles' },
                    { name: 'Surfing Boards & Accessories' },
                    { name: 'Diving & Snorkeling Gear' },
                    { name: 'Boating & Kayaking Equipment' },
                    { name: 'Water Safety & Apparel' },
                ],
            },
            {
                name: 'Combat Sports & Martial Arts',
                children: [
                    { name: 'Boxing Gloves & Bags' },
                    { name: 'Martial Arts Uniforms & Belts' },
                    { name: 'Protective Gear & Pads' },
                ],
            },
            {
                name: 'Skate & Urban Sports',
                children: [
                    { name: 'Skateboards & Longboards' },
                    { name: 'Inline Skates & Rollerblades' },
                    { name: 'Protective Pads & Helmets' },
                ],
            },
            {
                name: 'Exercise & Fitness',
                children: [
                    { name: 'Strength Training' },
                    { name: 'Cardio Equipment' },
                    { name: 'Yoga & Pilates' },
                    { name: 'Fitness Accessories' },
                ],
            },
            {
                name: 'Outdoor Recreation',
                children: [
                    { name: 'Camping & Hiking Gear' },
                    { name: 'Hiking Backpacks & Daypacks' },
                    { name: 'Tents & Shelters' },
                    { name: 'Sleeping Bags & Mats' },
                    { name: 'Fishing Gear & Tackle' },
                ],
            },
            {
                name: 'Cycling & Micro Mobility',
                children: [
                    { name: 'Bicycles & E bikes' },
                    { name: 'Helmets & Protective Gear' },
                    { name: 'Cycling Apparel & Accessories' },
                ],
            },
        ],
    },
    {
        name: 'Toys & Games',
        children: [
            {
                name: 'Baby & Toddler (0-3 years)',
                children: [
                    { name: 'Rattles & Teethers' },
                    { name: 'Activity Gyms & Playmats' },
                    { name: 'Early Learning Toys' },
                    { name: 'Soft Toys & Dolls' },
                    { name: 'Bath Toys' },
                    { name: 'Musical Toys' },
                    { name: 'Push & Pull Toys' },
                ],
            },
            {
                name: 'Preschool (3-5 years)',
                children: [
                    { name: 'Pretend Play & Dress Up' },
                    { name: 'Building Toys & Blocks' },
                    { name: 'Puzzles & Games' },
                    { name: 'Arts & Crafts Supplies' },
                    { name: 'Ride On Toys & Wagons' },
                    { name: 'Interactive & Electronic Toys' },
                ],
            },
            {
                name: 'Kids (6-12 years)',
                children: [
                    { name: 'Action Figures & Playsets' },
                    { name: 'Dolls & Stuffed Animals' },
                    { name: 'Advanced Building Sets' },
                    { name: 'Board Games & Family Games' },
                    { name: 'Science & Discovery Kits' },
                ],
            },
            {
                name: 'Teens & Adults',
                children: [
                    { name: 'Video Games' },
                    { name: 'Strategy & Tabletop Games' },
                    { name: 'Collectibles & Figurines' },
                ],
            },
            {
                name: 'Outdoor Toys & Play Equipment',
                children: [
                    { name: 'Outdoor Play Toys' },
                    { name: 'Trampolines & Playhouses' },
                    { name: 'Swing Sets & Slides' },
                    { name: 'Pool Toys & Inflatables' },
                ],
            },
        ],
    },
    {
        name: 'Stationery & Digital Goods',
        children: [
            {
                name: 'Writing & Correction',
                children: [
                    { name: 'Pens' },
                    { name: 'Pencils' },
                    { name: 'Markers & Highlighters' },
                    { name: 'Erasers & Correction Fluid' },
                    { name: 'Refills' },
                ],
            },
            {
                name: 'Paper & Notebooks',
                children: [
                    { name: 'Notebooks & Journals' },
                    { name: 'Notepads & Sticky Notes' },
                    { name: 'Envelopes & Letterheads' },
                    { name: 'Copy Paper & Printing Paper' },
                    { name: 'Drawing Paper & Sketchbooks' },
                ],
            },
            {
                name: 'Office & School Supplies',
                children: [
                    { name: 'Files & Folders' },
                    { name: 'Desk Organizers & Trays' },
                    { name: 'Staplers Punches & Fasteners' },
                    { name: 'Paper Clips & Binder Clips' },
                    { name: 'Tapes & Adhesives' },
                    { name: 'Scissors & Cutters' },
                    { name: 'Calculators & Stationery Sets' },
                ],
            },
            {
                name: 'Art & Craft',
                children: [
                    { name: 'Paints & Brushes' },
                    { name: 'Drawing & Sketching Supplies' },
                    { name: 'Craft Materials & Kits' },
                    { name: 'Calligraphy & Lettering Supplies' },
                    { name: 'Scrapbooking & Card Making Supplies' },
                    { name: 'Art & Craft Supplies' },
                ],
            },
            {
                name: 'Digital Goods',
                children: [
                    { name: 'E-books & Audiobooks' },
                    { name: 'Software & Apps' },
                    { name: 'Online Courses & Subscriptions' },
                    { name: 'Digital Art & Design Assets' },
                ],
            },
            {
                name: 'Gift Cards & Vouchers',
                children: [
                    { name: 'Store Gift Cards' },
                    { name: 'E Vouchers & Digital Codes' },
                ],
            },
        ],
    },
    {
        name: 'Automotive',
        children: [
            {
                name: 'Tires & Wheels',
                children: [
                    { name: 'Car Tires & Wheels' },
                    { name: 'Motorcycle Tires & Wheels' },
                    { name: 'Bicycle Tires & Wheels' },
                    { name: 'Commercial Vehicle Tires & Wheels' },
                    { name: 'Wheel Rims & Hubs' },
                ],
            },
            {
                name: 'Parts & Spares',
                children: [
                    { name: 'Engine Parts & Components' },
                    { name: 'Brake Systems &Pads' },
                    { name: 'Suspension & Steering' },
                    { name: 'Transmission & Drivetrain' },
                    { name: 'Filters & Belts' },
                    { name: 'Lighting & Bulbs' },
                ],
            },
            {
                name: 'Accessories & Styling',
                children: [
                    { name: 'Interior Accessories' },
                    { name: 'Exterior Accessories' },
                    { name: 'Seat Covers & Mats' },
                    { name: 'Roof Racks & Carriers' },
                    { name: 'Covers & Car Protection' },
                ],
            },
            {
                name: 'Care & Maintenance',
                children: [
                    { name: 'Car Wash & Detailing' },
                    { name: 'Cleaning Supplies & Brushes' },
                    { name: 'Polishes & Waxes' },
                ],
            },
            {
                name: 'Oils & Fluids',
                children: [
                    { name: 'Engine Oil & Lubricants' },
                    { name: 'Transmission Fluid & Coolants' },
                    { name: 'Brake Fluid & Additives' },
                ],
            },
            {
                name: 'Batteries & Electrical',
                children: [
                    { name: 'Car Batteries' },
                    { name: 'Motorcycle Batteries' },
                    { name: 'Commercial Vehicle Batteries' },
                    { name: 'Chargers' },
                    { name: 'Starters & Alternators' },
                    { name: 'Wiring Harness & Connectors' },
                ],
            },
            {
                name: 'Tools & Equipment',
                children: [
                    { name: 'Garage Tools & Jacks' },
                    { name: 'Diagnostic Tools & Scanners' },
                    { name: 'Workshop Equipment' },
                ],
            },
            {
                name: 'Electronics & Infotainment',
                children: [
                    { name: 'Head Units & Stereos' },
                    { name: 'GPS & Navigation' },
                    { name: 'Dash Cams & Cameras' },
                    { name: 'Sensors & Parking Aids' },
                ],
            },
            {
                name: 'Safety & Security',
                children: [
                    { name: 'Car Alarms & Tracking' },
                    { name: 'Child Seats & Boosters' },
                    { name: 'Fire Extinguishers & Safety Kits' },
                ],
            },
        ],
    },
];

/**
 * Recursively create categories
 */
async function createCategory(
    data: CategoryData,
    level: number,
    sortOrder: number,
    parentId?: string,
    parentSlug?: string,
): Promise<void> {
    const slug = generateSlug(data.name, parentSlug);

    // Check if category already exists
    const existing = await prisma.category.findUnique({
        where: { slug },
    });

    let categoryId: string;

    if (existing) {
        console.log(`  Skipping existing: ${data.name} (${slug})`);
        categoryId = existing.id;
    } else {
        const category = await prisma.category.create({
            data: {
                name: data.name,
                slug,
                level,
                sortOrder,
                parentId,
                isActive: true,
            },
        });
        console.log(`  Created: ${data.name} (Level ${level})`);
        categoryId = category.id;
    }

    // Create children recursively
    if (data.children && data.children.length > 0) {
        for (let i = 0; i < data.children.length; i++) {
            await createCategory(
                data.children[i],
                level + 1,
                i + 1,
                categoryId,
                slug,
            );
        }
    }
}

/**
 * Main seed function
 */
async function seedCategories() {
    console.log('🌱 Starting category seed...\n');

    try {
        // Create Level 1 categories and their children
        for (let i = 0; i < categoryData.length; i++) {
            console.log(`\n📁 Creating: ${categoryData[i].name}`);
            await createCategory(categoryData[i], 1, i + 1);
        }

        // Summary
        const totalCategories = await prisma.category.count();
        const level1Count = await prisma.category.count({ where: { level: 1 } });
        const level2Count = await prisma.category.count({ where: { level: 2 } });
        const level3Count = await prisma.category.count({ where: { level: 3 } });

        console.log('\n✅ Category seed completed!');
        console.log(`   Total categories: ${totalCategories}`);
        console.log(`   Level 1: ${level1Count}`);
        console.log(`   Level 2: ${level2Count}`);
        console.log(`   Level 3: ${level3Count}`);
    } catch (error) {
        console.error('❌ Error seeding categories:', error);
        throw error;
    }
}

// Run the seed
seedCategories()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });