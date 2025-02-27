import type { CategorySlug } from './types';

export interface CategoryDefinition {
  slug: CategorySlug;
  name: string;
  nameUr: string;
  description: string;
  descriptionUr: string;
  image: string;
  subcategories: string[];
  ratingCriteria: string[];
}

export const CATEGORIES: CategoryDefinition[] = [
  {
    slug: 'property',
    name: 'Property',
    nameUr: 'جائیداد',
    description: 'Apartments, villas, farmhouses, event venues, and commercial spaces across Pakistan.',
    descriptionUr: 'پاکستان بھر میں اپارٹمنٹس، ولاز، فارم ہاؤسز اور کمرشل جگہیں۔',
    image: '/src/assets/images/listing_lahore_apartment_1795779408062.jpg',
    subcategories: [
      'Apartments',
      'Houses & Villas',
      'Commercial Spaces',
      'Event Spaces',
      'Farmhouses',
      'Rooms & Hostels',
    ],
    ratingCriteria: ['Cleanliness', 'Location', 'Accuracy', 'Value'],
  },
  {
    slug: 'vehicles',
    name: 'Vehicles',
    nameUr: 'گاڑیاں',
    description: 'Self-drive & chauffeur SUVs, sedans, motorcycles, loaders, and heavy transport.',
    descriptionUr: 'سیلف ڈرائیو اور ڈرائیور کے ساتھ ایس یو وی، کاریں، موٹرسائیکلیں اور ٹرک۔',
    image: '/src/assets/images/listing_toyota_fortuner_1795779411381.jpg',
    subcategories: [
      'Cars',
      'Motorcycles',
      'Bicycles',
      'Trucks & Loaders',
      'Rickshaws',
      'Trailers',
      'Heavy Machinery',
    ],
    ratingCriteria: ['Condition', 'Cleanliness', 'Fuel Efficiency', 'Handover'],
  },
  {
    slug: 'clothes',
    name: 'Couture & Apparel',
    nameUr: 'ملبوسات',
    description: 'Designer bridal lehengas, groom sherwanis, formal wear, and ceremonial ensembles.',
    descriptionUr: 'ڈیزائنر دلہن لہنگے، شیروانی، فارمل ملبوسات اور تقریباتی لباس۔',
    image: '/src/assets/images/listing_bridal_couture_1795779410745.jpg',
    subcategories: [
      'Wedding & Formal',
      'Designer Outfits',
      'Seasonal Clothing',
      'Costumes',
      'Accessories',
      'Maternity & Kids',
    ],
    ratingCriteria: ['Fabric Quality', 'Fit Accuracy', 'Cleanliness', 'Packaging'],
  },
  {
    slug: 'equipment',
    name: 'Equipment',
    nameUr: 'آلات و مشینری',
    description: 'Cinema cameras, farming tools, medical gear, catering units, and sports equipment.',
    descriptionUr: 'سنیما کیمرے، زرعی آلات، طبی سامان، کیٹرنگ اور کھیلوں کا سامان۔',
    image: '/src/assets/images/listing_cinema_camera_1795779412939.jpg',
    subcategories: [
      'Farming Equipment',
      'Electronics',
      'Medical Equipment',
      'Kitchen & Catering',
      'Sports & Fitness',
      'Gaming Items',
    ],
    ratingCriteria: ['Performance', 'Accessories Included', 'Condition', 'Value'],
  },
  {
    slug: 'service_providers',
    name: 'Service Providers',
    nameUr: 'ماہرین و خدمات',
    description: 'Vetted event crews, hospitality teams, skilled technicians, drivers, and specialists.',
    descriptionUr: 'تصدیق شدہ ایونٹ عملہ، ماہر ٹیکنیشنز، ڈرائیورز اور دیگر خدمات۔',
    image: '/src/assets/images/listing_event_catering_1795779414727.jpg',
    subcategories: [
      'Skilled Workers',
      'Technical Staff',
      'Event Staff',
      'Agricultural Labor',
      'Domestic Help',
      'Drivers',
      'Medical Services',
      'Pilot Services',
    ],
    ratingCriteria: ['Punctuality', 'Professionalism', 'Skill Quality', 'Communication'],
  },
  {
    slug: 'animals',
    name: 'Equestrian & Animals',
    nameUr: 'جانور و گھڑ سواری',
    description: 'Ceremonial Arabian horses, polo mounts, working animals, and veterinary care.',
    descriptionUr: 'تقریباتی عربی گھوڑے، گھڑ سواری، زرعی جانور اور ویٹرنری خدمات۔',
    image: '/src/assets/images/listing_arabian_horse_1795779452308.jpg',
    subcategories: ['Pets & Breeding', 'Working Animals', 'Veterinary Services'],
    ratingCriteria: ['Health & Care', 'Temperament', 'Handler Support', 'Accuracy'],
  },
  {
    slug: 'boat',
    name: 'Boats & Marine',
    nameUr: 'کشتیاں اور یاٹ',
    description: 'Karachi Arabian Sea yachts, fishing charters, passenger ferries, and marine gear.',
    descriptionUr: 'کراچی سمندری یاٹ، فشنگ بوٹس، مسافر فیری اور بحری آلات۔',
    image: '/src/assets/images/listing_karachi_yacht_1795779415798.jpg',
    subcategories: [
      'Fishing Boats',
      'Passenger Ferries',
      'Recreational Boats',
      'Yachts & Speedboats',
      'Cargo Vessels',
      'Boat Equipment',
    ],
    ratingCriteria: ['Safety Gear', 'Crew Service', 'Cleanliness', 'Route Experience'],
  },
  {
    slug: 'air_transport',
    name: 'Air Transport',
    nameUr: 'فضائی سفر',
    description: 'Private charter planes, northern areas helicopters, air ambulances, and air cargo.',
    descriptionUr: 'چارٹر طیارے، ہیلی کاپٹر سروسز، ایئر ایمبولینس اور کارگو طیارے۔',
    image: '/src/assets/images/listing_charter_jet_1795779413642.jpg',
    subcategories: [
      'Charter Planes',
      'Helicopter Services',
      'Air Ambulance',
      'Cargo Aircraft',
      'Pilot Services',
    ],
    ratingCriteria: ['Safety Standards', 'Schedule Precision', 'Cabin Comfort', 'Crew'],
  },
];

export const CATEGORY_MAP: Record<CategorySlug, CategoryDefinition> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.slug] = item;
    return acc;
  },
  {} as Record<CategorySlug, CategoryDefinition>
);

export const PAKISTAN_CITIES = [
  { name: 'Lahore', province: 'Punjab', lat: 31.5204, lng: 74.3587 },
  { name: 'Islamabad', province: 'ICT', lat: 33.6844, lng: 73.0479 },
  { name: 'Karachi', province: 'Sindh', lat: 24.8607, lng: 67.0011 },
  { name: 'Rawalpindi', province: 'Punjab', lat: 33.5651, lng: 73.0169 },
  { name: 'Faisalabad', province: 'Punjab', lat: 31.4504, lng: 73.135 },
  { name: 'Multan', province: 'Punjab', lat: 30.1575, lng: 71.5249 },
  { name: 'Peshawar', province: 'KPK', lat: 34.0151, lng: 71.5249 },
  { name: 'Skardu', province: 'Gilgit-Baltistan', lat: 35.2971, lng: 75.6333 },
] as const;

export function isValidCategory(category: string): category is CategorySlug {
  return Object.prototype.hasOwnProperty.call(CATEGORY_MAP, category);
}

export function validateCategorySubcategory(
  category: string,
  subcategory: string
): { valid: boolean; error?: string } {
  if (!isValidCategory(category)) {
    return { valid: false, error: `Invalid category "${category}".` };
  }
  const def = CATEGORY_MAP[category];
  const trimmed = subcategory.trim();
  if (!trimmed) {
    return { valid: false, error: 'Subcategory is required.' };
  }
  const matched = def.subcategories.find(
    (s) => s.toLowerCase() === trimmed.toLowerCase()
  );
  if (!matched) {
    return {
      valid: false,
      error: `Subcategory "${trimmed}" does not belong to category "${def.name}". Valid options: ${def.subcategories.join(', ')}.`,
    };
  }
  return { valid: true };
}
