import { PrismaClient, RoleName, PropertyType, PropertyStatus, ReservationStatus, PaymentStatus, RefundStatus, TicketPriority, TicketStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function utcDateOffset(daysFromToday: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday));
}

async function main() {
  console.log('🌍 Starting TripSphere database seed...');

  // 1. Roles
  const roleDefinitions: Array<{ name: RoleName; description: string; permissions: string[] }> = [
    {
      name: 'TRAVELER',
      description: 'End-user traveler who searches properties, books rooms, and manages itineraries.',
      permissions: ['properties:read', 'bookings:own', 'itineraries:own', 'tickets:create', 'notifications:own'],
    },
    {
      name: 'PROPERTY_MANAGER',
      description: 'Hospitality partner managing assigned properties, room inventory, rate plans, and reservations.',
      permissions: ['properties:manage_own', 'inventory:manage_own', 'reservations:view_own_property', 'analytics:own_property'],
    },
    {
      name: 'SUPPORT_AGENT',
      description: 'Booking support specialist assisting travelers with cancellations, refunds, and tickets.',
      permissions: ['bookings:lookup', 'cancellations:assist', 'refunds:review', 'tickets:manage', 'audit:read_support'],
    },
    {
      name: 'ADMIN',
      description: 'Platform administrator with full oversight of users, properties, payments, audits, and system health.',
      permissions: ['*'],
    },
  ];

  const roles: Record<RoleName, string> = {} as Record<RoleName, string>;
  for (const def of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { name: def.name },
      update: { description: def.description, permissions: def.permissions },
      create: def,
    });
    roles[def.name] = role.id;
  }

  // 2. Demo Users (Synthetic data only — safe documented credentials)
  const passwordHash = await bcrypt.hash('TripSphere@2026', 10);

  const demoUsers = [
    { email: 'traveler@tripsphere.demo', firstName: 'Maya', lastName: 'Lin', phone: '+1-415-555-0101', role: 'TRAVELER' as RoleName },
    { email: 'alex.traveler@tripsphere.demo', firstName: 'Alex', lastName: 'Rivera', phone: '+1-212-555-0102', role: 'TRAVELER' as RoleName },
    { email: 'manager@tripsphere.demo', firstName: 'Claire', lastName: 'Dubois', phone: '+33-1-5555-0103', role: 'PROPERTY_MANAGER' as RoleName },
    { email: 'manager2@tripsphere.demo', firstName: 'Kenji', lastName: 'Sato', phone: '+81-3-5555-0104', role: 'PROPERTY_MANAGER' as RoleName },
    { email: 'support@tripsphere.demo', firstName: 'Priya', lastName: 'Nair', phone: '+44-20-5555-0105', role: 'SUPPORT_AGENT' as RoleName },
    { email: 'admin@tripsphere.demo', firstName: 'David', lastName: 'Chen', phone: '+1-650-555-0106', role: 'ADMIN' as RoleName },
  ];

  const users: Record<string, string> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { firstName: u.firstName, lastName: u.lastName, roleId: roles[u.role], isEmailVerified: true, isActive: true },
      create: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        roleId: roles[u.role],
        isEmailVerified: true,
        isActive: true,
      },
    });
    users[u.email] = user.id;
  }

  // 3. Amenities
  const amenityList = [
    { code: 'WIFI', name: 'Free High-Speed Wi-Fi', category: 'CONNECTIVITY', icon: 'wifi' },
    { code: 'POOL', name: 'Infinity Pool', category: 'LEISURE', icon: 'waves' },
    { code: 'SPA', name: 'Luxury Spa & Wellness', category: 'LEISURE', icon: 'sparkles' },
    { code: 'GYM', name: 'Fitness Center', category: 'WELLNESS', icon: 'dumbbell' },
    { code: 'PARKING', name: 'Free Private Parking', category: 'CONVENIENCE', icon: 'car' },
    { code: 'RESTAURANT', name: 'Fine Dining Restaurant', category: 'DINING', icon: 'utensils' },
    { code: 'BAR', name: 'Rooftop Bar & Lounge', category: 'DINING', icon: 'wine' },
    { code: 'AIRPORT_SHUTTLE', name: 'Airport Shuttle', category: 'TRANSPORT', icon: 'plane' },
    { code: 'BEACH_ACCESS', name: 'Private Beach Access', category: 'LOCATION', icon: 'umbrella' },
    { code: 'PET_FRIENDLY', name: 'Pet Friendly', category: 'POLICY', icon: 'paw-print' },
    { code: 'ROOM_SERVICE', name: '24/7 Room Service', category: 'SERVICE', icon: 'bell-concierge' },
    { code: 'BREAKFAST', name: 'Complimentary Breakfast', category: 'DINING', icon: 'coffee' },
    { code: 'BUSINESS_CENTER', name: 'Business Lounge', category: 'WORK', icon: 'briefcase' },
    { code: 'CONCIERGE', name: '24-Hour Concierge', category: 'SERVICE', icon: 'shield-check' },
  ];

  const amenities: Record<string, string> = {};
  for (const a of amenityList) {
    const row = await prisma.amenity.upsert({
      where: { code: a.code },
      update: a,
      create: a,
    });
    amenities[a.code] = row.id;
  }

  // 4. Cancellation Policies
  const flexiblePolicy = await prisma.cancellationPolicy.upsert({
    where: { name: 'Flexible 24h' },
    update: {},
    create: {
      name: 'Flexible 24h',
      description: 'Free cancellation up to 24 hours before check-in. 50% penalty thereafter.',
      freeCancelHours: 24,
      penaltyPercent: 50,
      noShowPenaltyPct: 100,
      isRefundable: true,
    },
  });

  const moderatePolicy = await prisma.cancellationPolicy.upsert({
    where: { name: 'Moderate 72h' },
    update: {},
    create: {
      name: 'Moderate 72h',
      description: 'Free cancellation up to 72 hours before check-in. 75% penalty thereafter.',
      freeCancelHours: 72,
      penaltyPercent: 75,
      noShowPenaltyPct: 100,
      isRefundable: true,
    },
  });

  const strictPolicy = await prisma.cancellationPolicy.upsert({
    where: { name: 'Non-Refundable' },
    update: {},
    create: {
      name: 'Non-Refundable',
      description: 'Special discounted rate. No refund upon cancellation.',
      freeCancelHours: 0,
      penaltyPercent: 100,
      noShowPenaltyPct: 100,
      isRefundable: false,
    },
  });

  // 5. Tax Rules
  const existingTaxes = await prisma.taxRule.count();
  if (existingTaxes === 0) {
    await prisma.taxRule.createMany({
      data: [
        { country: 'France', name: 'VAT & City Tax', ratePercent: 10.0, fixedMinor: 500 },
        { country: 'Japan', name: 'Consumption & Accommodation Tax', ratePercent: 10.0, fixedMinor: 200 },
        { country: 'Indonesia', name: 'Government Tax & Service', ratePercent: 11.0, fixedMinor: 0 },
        { country: 'United States', name: 'State Occupancy & Sales Tax', ratePercent: 14.75, fixedMinor: 350 },
        { country: 'Greece', name: 'Tourism VAT & Climate Fee', ratePercent: 13.0, fixedMinor: 400 },
        { country: 'United Kingdom', name: 'UK Hospitality VAT', ratePercent: 20.0, fixedMinor: 0 },
        { country: 'United Arab Emirates', name: 'Municipality & Tourism Dirham', ratePercent: 12.0, fixedMinor: 550 },
        { country: 'Switzerland', name: 'Swiss Lodging VAT', ratePercent: 8.1, fixedMinor: 450 },
        { country: 'Spain', name: 'IVA & Barcelona Tourist Tax', ratePercent: 10.0, fixedMinor: 350 },
        { country: 'DEFAULT', name: 'Standard Hospitality Tax', ratePercent: 12.0, fixedMinor: 0 },
      ],
    });
  }

  // 6. Discount Rules
  const discounts = [
    {
      code: 'WELCOME10',
      name: 'Welcome 10% Off',
      description: '10% off your first TripSphere reservation (minimum 1 night).',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      minNights: 1,
      minAmountMinor: 10000,
    },
    {
      code: 'SUMMER15',
      name: 'Seasonal Escape 15%',
      description: 'Save 15% on stays of 2 nights or longer.',
      discountType: 'PERCENTAGE',
      discountValue: 15,
      minNights: 2,
      minAmountMinor: 20000,
    },
    {
      code: 'LONGSTAY20',
      name: 'Extended Stay 20%',
      description: 'Enjoy 20% off when booking 5 nights or more.',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      minNights: 5,
      minAmountMinor: 40000,
    },
    {
      code: 'LUXURY50',
      name: 'Suite Credit $50',
      description: 'Flat $50 credit on bookings above $450.',
      discountType: 'FIXED_MINOR',
      discountValue: 5000,
      minNights: 1,
      minAmountMinor: 45000,
    },
  ];

  for (const d of discounts) {
    await prisma.discountRule.upsert({
      where: { code: d.code },
      update: {},
      create: {
        ...d,
        validFrom: utcDateOffset(-30),
        validUntil: utcDateOffset(365),
        isActive: true,
      },
    });
  }

  // 7. Properties, Images, Room Types, Rate Plans, Seasonal Rates & 90-Day Inventory
  const propertySeeds = [
    {
      slug: 'le-grand-lumiere-paris',
      name: 'Le Grand Lumière Paris',
      manager: 'manager@tripsphere.demo',
      description: 'An iconic Haussmann-era luxury hotel overlooking the Seine with sunlit marble suites, Michelin-inspired dining, and a tranquil underground spa minutes from the Louvre.',
      propertyType: 'HOTEL' as PropertyType,
      starRating: 5,
      guestRating: 9.4,
      reviewCount: 642,
      address: '14 Rue de Rivoli',
      city: 'Paris',
      state: 'Île-de-France',
      country: 'France',
      postalCode: '75001',
      latitude: 48.8566,
      longitude: 2.3522,
      isFeatured: true,
      isTrending: true,
      timezone: 'Europe/Paris',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'SPA', 'RESTAURANT', 'BAR', 'CONCIERGE', 'ROOM_SERVICE', 'BREAKFAST', 'AIRPORT_SHUTTLE'],
      images: [
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&q=80',
        'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=80',
        'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=1200&q=80',
      ],
      rooms: [
        { code: 'CLASSIC-Q', name: 'Classic Parisian Queen', bed: '1 Queen Bed', size: 28, maxOcc: 2, maxA: 2, maxC: 0, base: 34000, total: 6 },
        { code: 'SEINE-DLX', name: 'Deluxe Seine View King', bed: '1 King Bed', size: 38, maxOcc: 3, maxA: 2, maxC: 1, base: 46500, total: 4 },
        { code: 'ROYAL-STE', name: 'Royal Terrace Suite', bed: '1 King Bed + Sofa Bed', size: 68, maxOcc: 4, maxA: 3, maxC: 2, base: 82000, total: 2 },
      ],
    },
    {
      slug: 'aura-clifftop-resort-santorini',
      name: 'Aura Clifftop Resort Santorini',
      manager: 'manager@tripsphere.demo',
      description: 'Carved into the volcanic caldera of Oia, Aura pairs whitewashed Cycladic architecture with private plunge pools, uninterrupted sunset views, and farm-to-table Aegean cuisine.',
      propertyType: 'RESORT' as PropertyType,
      starRating: 5,
      guestRating: 9.7,
      reviewCount: 418,
      address: 'Caldera Promenade 22',
      city: 'Santorini',
      state: 'South Aegean',
      country: 'Greece',
      postalCode: '84702',
      latitude: 36.4618,
      longitude: 25.3753,
      isFeatured: true,
      isTrending: true,
      timezone: 'Europe/Athens',
      policyId: moderatePolicy.id,
      amenities: ['WIFI', 'POOL', 'SPA', 'RESTAURANT', 'BAR', 'BREAKFAST', 'CONCIERGE', 'AIRPORT_SHUTTLE'],
      images: [
        'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=1200&q=80',
        'https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1200&q=80',
        'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80',
      ],
      rooms: [
        { code: 'CALDERA-STD', name: 'Caldera View Suite', bed: '1 King Bed', size: 42, maxOcc: 2, maxA: 2, maxC: 0, base: 52000, total: 5 },
        { code: 'PLUNGE-VLA', name: 'Sunset Plunge Pool Villa', bed: '1 King Bed', size: 64, maxOcc: 3, maxA: 2, maxC: 1, base: 78000, total: 3 },
      ],
    },
    {
      slug: 'aman-canopy-ubud-bali',
      name: 'Canopy Retreat & Spa Ubud',
      manager: 'manager2@tripsphere.demo',
      description: 'Surrounded by emerald rice terraces and tropical rainforest, Canopy Retreat delivers serene bamboo-and-teak villas, holistic Balinese spa rituals, and sunrise yoga pavilions.',
      propertyType: 'VILLA' as PropertyType,
      starRating: 5,
      guestRating: 9.5,
      reviewCount: 512,
      address: 'Jalan Raya Sayan 88',
      city: 'Bali',
      state: 'Ubud',
      country: 'Indonesia',
      postalCode: '80571',
      latitude: -8.5069,
      longitude: 115.2625,
      isFeatured: true,
      isTrending: true,
      timezone: 'Asia/Makassar',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'POOL', 'SPA', 'GYM', 'RESTAURANT', 'BREAKFAST', 'AIRPORT_SHUTTLE', 'PARKING'],
      images: [
        'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80',
        'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200&q=80',
        'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200&q=80',
      ],
      rooms: [
        { code: 'RICE-PAV', name: 'Terrace Garden Pavilion', bed: '1 King Bed', size: 48, maxOcc: 2, maxA: 2, maxC: 0, base: 24500, total: 6 },
        { code: 'JUNGLE-POOL', name: 'Infinity Jungle Pool Villa', bed: '1 King Bed', size: 85, maxOcc: 4, maxA: 2, maxC: 2, base: 42000, total: 4 },
      ],
    },
    {
      slug: 'shinjuku-horizon-hotel-tokyo',
      name: 'Shinjuku Horizon Hotel Tokyo',
      manager: 'manager2@tripsphere.demo',
      description: 'Sleek Japanese minimalism meets skyline panoramas. Steps from Shinjuku Station with an onsen-inspired bathhouse, rooftop cocktail bar, and whisper-quiet smart rooms.',
      propertyType: 'HOTEL' as PropertyType,
      starRating: 4,
      guestRating: 9.1,
      reviewCount: 938,
      address: '2-14-8 Nishi-Shinjuku',
      city: 'Tokyo',
      state: 'Tokyo',
      country: 'Japan',
      postalCode: '160-0023',
      latitude: 35.6895,
      longitude: 139.6917,
      isFeatured: true,
      isTrending: true,
      timezone: 'Asia/Tokyo',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'SPA', 'GYM', 'RESTAURANT', 'BAR', 'CONCIERGE', 'BUSINESS_CENTER'],
      images: [
        'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=1200&q=80',
        'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80',
        'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200&q=80',
      ],
      rooms: [
        { code: 'URBAN-DBL', name: 'Urban Compact Double', bed: '1 Double Bed', size: 22, maxOcc: 2, maxA: 2, maxC: 0, base: 18500, total: 10 },
        { code: 'SKY-TWN', name: 'Skyline Corner Twin', bed: '2 Twin Beds', size: 32, maxOcc: 3, maxA: 2, maxC: 1, base: 26500, total: 6 },
        { code: 'HORIZON-STE', name: 'Horizon Executive Suite', bed: '1 King Bed', size: 54, maxOcc: 4, maxA: 3, maxC: 1, base: 44000, total: 2 },
      ],
    },
    {
      slug: 'mercer-house-nyc',
      name: 'The Mercer House New York',
      manager: 'manager@tripsphere.demo',
      description: 'A refined SoHo loft-style sanctuary blending exposed brick warmth, curated contemporary art, rooftop views of Manhattan, and effortless proximity to downtown dining.',
      propertyType: 'BOUTIQUE' as PropertyType,
      starRating: 5,
      guestRating: 9.0,
      reviewCount: 721,
      address: '147 Mercer Street',
      city: 'New York',
      state: 'NY',
      country: 'United States',
      postalCode: '10012',
      latitude: 40.7248,
      longitude: -73.9988,
      isFeatured: true,
      isTrending: false,
      timezone: 'America/New_York',
      policyId: moderatePolicy.id,
      amenities: ['WIFI', 'GYM', 'RESTAURANT', 'BAR', 'ROOM_SERVICE', 'CONCIERGE', 'PET_FRIENDLY', 'BUSINESS_CENTER'],
      images: [
        'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1200&q=80',
        'https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=1200&q=80',
        'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?w=1200&q=80',
      ],
      rooms: [
        { code: 'SOHO-Q', name: 'SoHo Studio Queen', bed: '1 Queen Bed', size: 29, maxOcc: 2, maxA: 2, maxC: 0, base: 31000, total: 8 },
        { code: 'LOFT-K', name: 'Cast-Iron Loft King', bed: '1 King Bed', size: 46, maxOcc: 3, maxA: 2, maxC: 1, base: 49000, total: 4 },
      ],
    },
    {
      slug: 'alpine-crest-chalet-zermatt',
      name: 'Alpine Crest Lodge Zermatt',
      manager: 'manager@tripsphere.demo',
      description: 'Ski-in/ski-out timber elegance directly facing the Matterhorn. Unwind beside crackling fireplaces, heated outdoor mineral pools, and authentic Swiss culinary evenings.',
      propertyType: 'LODGE' as PropertyType,
      starRating: 5,
      guestRating: 9.6,
      reviewCount: 289,
      address: 'Bahnhofstrasse 54',
      city: 'Zermatt',
      state: 'Valais',
      country: 'Switzerland',
      postalCode: '3920',
      latitude: 46.0207,
      longitude: 7.7491,
      isFeatured: false,
      isTrending: true,
      timezone: 'Europe/Zurich',
      policyId: moderatePolicy.id,
      amenities: ['WIFI', 'POOL', 'SPA', 'RESTAURANT', 'BAR', 'BREAKFAST', 'CONCIERGE'],
      images: [
        'https://images.unsplash.com/photo-1519449556851-5720b33024e7?w=1200&q=80',
        'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?w=1200&q=80',
        'https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?w=1200&q=80',
      ],
      rooms: [
        { code: 'ALPINE-K', name: 'Matterhorn View King', bed: '1 King Bed', size: 35, maxOcc: 2, maxA: 2, maxC: 0, base: 48000, total: 5 },
        { code: 'CHALET-FAM', name: 'Family Timber Suite', bed: '1 King Bed + 2 Twins', size: 62, maxOcc: 4, maxA: 2, maxC: 2, base: 72000, total: 3 },
      ],
    },
    {
      slug: 'palm-azure-resort-dubai',
      name: 'Palm Azure Resort & Marina Dubai',
      manager: 'manager2@tripsphere.demo',
      description: 'Sun-drenched Arabian Gulf beachfront resort offering private cabanas, skyline infinity pools, family lagoon access, and world-class coastal gastronomy.',
      propertyType: 'RESORT' as PropertyType,
      starRating: 5,
      guestRating: 9.2,
      reviewCount: 804,
      address: 'Crescent Road West, Palm Jumeirah',
      city: 'Dubai',
      state: 'Dubai',
      country: 'United Arab Emirates',
      postalCode: '00000',
      latitude: 25.1124,
      longitude: 55.1390,
      isFeatured: false,
      isTrending: true,
      timezone: 'Asia/Dubai',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'POOL', 'SPA', 'GYM', 'BEACH_ACCESS', 'RESTAURANT', 'BAR', 'PARKING', 'AIRPORT_SHUTTLE', 'ROOM_SERVICE'],
      images: [
        'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=80',
        'https://images.unsplash.com/photo-1561501900-3701fa6a0864?w=1200&q=80',
        'https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=1200&q=80',
      ],
      rooms: [
        { code: 'SEA-KING', name: 'Arabian Gulf Deluxe King', bed: '1 King Bed', size: 45, maxOcc: 3, maxA: 2, maxC: 1, base: 36000, total: 8 },
        { code: 'BEACH-STE', name: 'Beachfront Panorama Suite', bed: '1 King Bed + Lounge', size: 78, maxOcc: 4, maxA: 3, maxC: 2, base: 64000, total: 3 },
      ],
    },
    {
      slug: 'kensington-garden-suites-london',
      name: 'Kensington Garden Suites London',
      manager: 'manager@tripsphere.demo',
      description: 'Thoughtfully serviced Georgian townhouse apartments near Hyde Park and South Kensington museums—ideal for both business travelers and families.',
      propertyType: 'APARTMENT' as PropertyType,
      starRating: 4,
      guestRating: 8.8,
      reviewCount: 465,
      address: '29 Queens Gate Terrace',
      city: 'London',
      state: 'Greater London',
      country: 'United Kingdom',
      postalCode: 'SW7 5PP',
      latitude: 51.4988,
      longitude: -0.1790,
      isFeatured: false,
      isTrending: false,
      timezone: 'Europe/London',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'BREAKFAST', 'CONCIERGE', 'PET_FRIENDLY', 'BUSINESS_CENTER'],
      images: [
        'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=80',
        'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80',
      ],
      rooms: [
        { code: 'STUDIO-1', name: 'Garden Studio Apartment', bed: '1 Queen Bed', size: 30, maxOcc: 2, maxA: 2, maxC: 0, base: 16500, total: 7 },
        { code: 'FLAT-2BR', name: 'Two-Bedroom Townhouse Suite', bed: '2 Queen Beds', size: 58, maxOcc: 4, maxA: 4, maxC: 0, base: 29500, total: 3 },
      ],
    },
    {
      slug: 'casa-sol-barcelona',
      name: 'Casa Sol Boutique Barcelona',
      manager: 'manager@tripsphere.demo',
      description: 'Bright Mediterranean charm in the heart of Eixample with patterned hydraulic tiles, sunny balcony rooms, tapas rooftop terrace, and easy walkability to Gaudí landmarks.',
      propertyType: 'BOUTIQUE' as PropertyType,
      starRating: 4,
      guestRating: 8.9,
      reviewCount: 530,
      address: 'Carrer de Mallorca 218',
      city: 'Barcelona',
      state: 'Catalonia',
      country: 'Spain',
      postalCode: '08008',
      latitude: 41.3917,
      longitude: 2.1649,
      isFeatured: false,
      isTrending: false,
      timezone: 'Europe/Madrid',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'POOL', 'RESTAURANT', 'BAR', 'BREAKFAST'],
      images: [
        'https://images.unsplash.com/photo-1549294413-26f195200c16?w=1200&q=80',
        'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=1200&q=80',
      ],
      rooms: [
        { code: 'PATIO-DBL', name: 'Sunny Patio Double', bed: '1 Queen Bed', size: 24, maxOcc: 2, maxA: 2, maxC: 0, base: 13500, total: 8 },
        { code: 'TERRACE-K', name: 'Eixample Terrace King', bed: '1 King Bed', size: 32, maxOcc: 3, maxA: 2, maxC: 1, base: 19500, total: 5 },
      ],
    },
    {
      slug: 'kyoto-bamboo-stay',
      name: 'Kamo River Stay Kyoto',
      manager: 'manager2@tripsphere.demo',
      description: 'An affordable yet serene modern ryokan-inspired stay beside the Kamo River offering tatami lounging corners, bicycle rentals, and peaceful temple-district access.',
      propertyType: 'HOTEL' as PropertyType,
      starRating: 3,
      guestRating: 8.7,
      reviewCount: 392,
      address: '102 Kiyamachi-dori',
      city: 'Kyoto',
      state: 'Kyoto',
      country: 'Japan',
      postalCode: '604-8002',
      latitude: 35.0116,
      longitude: 135.7681,
      isFeatured: false,
      isTrending: false,
      timezone: 'Asia/Tokyo',
      policyId: flexiblePolicy.id,
      amenities: ['WIFI', 'BREAKFAST', 'PARKING', 'CONCIERGE'],
      images: [
        'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1200&q=80',
        'https://images.unsplash.com/photo-1545569341-9eb8b30979d9?w=1200&q=80',
      ],
      rooms: [
        { code: 'KAMO-STD', name: 'Riverbank Standard Twin', bed: '2 Twin Beds', size: 21, maxOcc: 2, maxA: 2, maxC: 0, base: 9800, total: 9 },
        { code: 'TATAMI-Q', name: 'Modern Tatami Queen', bed: '1 Queen Futon Bed', size: 27, maxOcc: 3, maxA: 2, maxC: 1, base: 12900, total: 5 },
      ],
    },
  ];

  let firstPropertyId = '';
  let firstRoomTypeId = '';
  let firstRatePlanId = '';

  for (const p of propertySeeds) {
    const property = await prisma.property.upsert({
      where: { slug: p.slug },
      update: {
        status: PropertyStatus.ACTIVE,
        isFeatured: p.isFeatured,
        isTrending: p.isTrending,
      },
      create: {
        managerId: users[p.manager],
        name: p.name,
        slug: p.slug,
        description: p.description,
        propertyType: p.propertyType,
        status: PropertyStatus.ACTIVE,
        starRating: p.starRating,
        guestRating: p.guestRating,
        reviewCount: p.reviewCount,
        address: p.address,
        city: p.city,
        state: p.state,
        country: p.country,
        postalCode: p.postalCode,
        latitude: p.latitude,
        longitude: p.longitude,
        isFeatured: p.isFeatured,
        isTrending: p.isTrending,
        timezone: p.timezone,
        cancellationPolicyId: p.policyId,
      },
    });

    if (!firstPropertyId) firstPropertyId = property.id;

    // Images
    const imgCount = await prisma.propertyImage.count({ where: { propertyId: property.id } });
    if (imgCount === 0) {
      await prisma.propertyImage.createMany({
        data: p.images.map((url, idx) => ({
          propertyId: property.id,
          url,
          caption: `${p.name} — View ${idx + 1}`,
          sortOrder: idx,
          isPrimary: idx === 0,
        })),
      });
    }

    // Amenities
    for (const code of p.amenities) {
      if (amenities[code]) {
        await prisma.propertyAmenity.upsert({
          where: { propertyId_amenityId: { propertyId: property.id, amenityId: amenities[code] } },
          update: {},
          create: { propertyId: property.id, amenityId: amenities[code] },
        });
      }
    }

    // Room Types, Rate Plans, Seasonal Rates & 90-day Inventory
    for (const r of p.rooms) {
      const roomType = await prisma.roomType.upsert({
        where: { propertyId_code: { propertyId: property.id, code: r.code } },
        update: { basePriceMinor: r.base },
        create: {
          propertyId: property.id,
          name: r.name,
          code: r.code,
          description: `Thoughtfully appointed ${r.name.toLowerCase()} offering ${r.size} sqm of serene comfort, blackout drapery, rainfall shower, and curated local amenities.`,
          bedConfiguration: r.bed,
          sizeSqm: r.size,
          maxOccupancy: r.maxOcc,
          maxAdults: r.maxA,
          maxChildren: r.maxC,
          basePriceMinor: r.base,
          currency: 'USD',
          amenities: ['Wi-Fi', 'Air Conditioning', 'Smart TV', 'Rainfall Shower', 'Mini Bar', 'Safe'],
          images: [p.images[1] || p.images[0], p.images[0]],
        },
      });

      if (!firstRoomTypeId) firstRoomTypeId = roomType.id;

      // Rate plans
      const flexRate = await prisma.ratePlan.upsert({
        where: { roomTypeId_code: { roomTypeId: roomType.id, code: 'FLEX-RO' } },
        update: {},
        create: {
          roomTypeId: roomType.id,
          name: 'Flexible Room Only',
          code: 'FLEX-RO',
          description: 'Free cancellation up to 24h before arrival. Pay securely online.',
          includesBreakfast: false,
          isRefundable: true,
          priceModifierPct: 0,
          cancellationPolicyId: flexiblePolicy.id,
        },
      });

      if (!firstRatePlanId) firstRatePlanId = flexRate.id;

      await prisma.ratePlan.upsert({
        where: { roomTypeId_code: { roomTypeId: roomType.id, code: 'FLEX-BB' } },
        update: {},
        create: {
          roomTypeId: roomType.id,
          name: 'Bed & Breakfast',
          code: 'FLEX-BB',
          description: 'Includes daily artisan breakfast buffet for all registered guests.',
          includesBreakfast: true,
          isRefundable: true,
          priceModifierPct: 12,
          cancellationPolicyId: flexiblePolicy.id,
        },
      });

      await prisma.ratePlan.upsert({
        where: { roomTypeId_code: { roomTypeId: roomType.id, code: 'NONREF-SAVE' } },
        update: {},
        create: {
          roomTypeId: roomType.id,
          name: 'Saver Non-Refundable',
          code: 'NONREF-SAVE',
          description: 'Best available rate with 10% instant savings. Non-refundable.',
          includesBreakfast: false,
          isRefundable: false,
          priceModifierPct: -10,
          cancellationPolicyId: strictPolicy.id,
        },
      });

      // Seasonal rate
      const existingSeasons = await prisma.seasonalRate.count({ where: { roomTypeId: roomType.id } });
      if (existingSeasons === 0) {
        await prisma.seasonalRate.create({
          data: {
            roomTypeId: roomType.id,
            name: 'Peak Holiday Season',
            startDate: utcDateOffset(15),
            endDate: utcDateOffset(45),
            multiplier: 1.2,
            priority: 10,
          },
        });
      }

      // 90-day inventory (idempotent upsert batch)
      const invCount = await prisma.roomInventory.count({ where: { roomTypeId: roomType.id } });
      if (invCount < 60) {
        const rows = [];
        for (let d = 0; d < 90; d++) {
          rows.push({
            roomTypeId: roomType.id,
            date: utcDateOffset(d),
            totalRooms: r.total,
            reservedRooms: 0,
            heldRooms: 0,
            stopSell: false,
          });
        }
        await prisma.roomInventory.createMany({ data: rows, skipDuplicates: true });
      }
    }
  }

  // 8. Sample Reservations, Payments, Itineraries, Notifications & Support Ticket
  const existingSample = await prisma.reservation.findUnique({ where: { bookingReference: 'TS-DEMO-1001' } });
  if (!existingSample && firstPropertyId && firstRoomTypeId && firstRatePlanId) {
    const res1 = await prisma.reservation.create({
      data: {
        bookingReference: 'TS-DEMO-1001',
        userId: users['traveler@tripsphere.demo'],
        propertyId: firstPropertyId,
        roomTypeId: firstRoomTypeId,
        ratePlanId: firstRatePlanId,
        checkInDate: utcDateOffset(14),
        checkOutDate: utcDateOffset(17),
        nights: 3,
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        status: ReservationStatus.CONFIRMED,
        currency: 'USD',
        subtotalMinor: 102000,
        discountMinor: 10200,
        taxMinor: 9680,
        totalMinor: 101480,
        discountCode: 'WELCOME10',
        specialRequests: 'High floor room with late check-in around 19:00.',
        confirmedAt: new Date(),
        guests: {
          create: [
            {
              firstName: 'Maya',
              lastName: 'Lin',
              email: 'traveler@tripsphere.demo',
              phone: '+1-415-555-0101',
              isPrimary: true,
            },
          ],
        },
        payments: {
          create: {
            provider: 'local_sandbox',
            providerPaymentId: 'pay_sandbox_demo_1001',
            amountMinor: 101480,
            currency: 'USD',
            status: PaymentStatus.CAPTURED,
            paymentMethod: 'SANDBOX_CARD',
            metadata: { last4: '4242', brand: 'Visa Sandbox' },
          },
        },
        itinerary: {
          create: {
            userId: users['traveler@tripsphere.demo'],
            title: 'Parisian Escape — Le Grand Lumière',
            summary: '3-night stay in central Paris with museum access & Seine river dining.',
            items: [
              { day: 1, title: 'Arrival & Check-In', time: '15:00', notes: '14 Rue de Rivoli, Paris' },
              { day: 2, title: 'Louvre & Tuileries Walk', time: '10:00', notes: '5-minute walk from hotel' },
              { day: 3, title: 'Montmartre & Sunset Dinner', time: '18:30', notes: 'Concierge can book rooftop table' },
              { day: 4, title: 'Check-Out', time: '11:00', notes: 'Airport shuttle optional' },
            ],
          },
        },
      },
    });

    await prisma.notification.createMany({
      data: [
        {
          userId: users['traveler@tripsphere.demo'],
          type: 'BOOKING_CONFIRMED',
          channel: 'IN_APP',
          title: 'Booking Confirmed: TS-DEMO-1001',
          message: 'Your 3-night stay at Le Grand Lumière Paris is confirmed. Check-in begins at 15:00.',
          isRead: false,
          sentAt: new Date(),
        },
        {
          userId: users['traveler@tripsphere.demo'],
          type: 'SYSTEM',
          channel: 'IN_APP',
          title: 'Welcome to TripSphere',
          message: 'Use promo code WELCOME10 on your next stay for 10% off eligible rooms.',
          isRead: true,
          sentAt: new Date(),
        },
      ],
    });

    await prisma.supportTicket.upsert({
      where: { ticketNumber: 'SUP-2026-0001' },
      update: {},
      create: {
        ticketNumber: 'SUP-2026-0001',
        userId: users['traveler@tripsphere.demo'],
        assignedToId: users['support@tripsphere.demo'],
        reservationId: res1.id,
        subject: 'Early airport shuttle request',
        description: 'Would love to confirm whether an airport shuttle is available for arrival around 13:30.',
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.IN_PROGRESS,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: users['admin@tripsphere.demo'],
        actorRole: 'ADMIN',
        action: 'SEED_INITIALIZED',
        resourceType: 'SYSTEM',
        resourceId: 'seed-v1',
        metadata: { propertiesSeeded: propertySeeds.length, sampleBooking: 'TS-DEMO-1001' },
      },
    });

    // Reserve the 3 nights in inventory so counts remain consistent
    for (let d = 14; d < 17; d++) {
      await prisma.roomInventory.updateMany({
        where: { roomTypeId: firstRoomTypeId, date: utcDateOffset(d) },
        data: { reservedRooms: { increment: 1 } },
      });
    }
  }

  // Create one past cancelled reservation with a processed refund for portal demo
  const existingSample2 = await prisma.reservation.findUnique({ where: { bookingReference: 'TS-DEMO-1002' } });
  if (!existingSample2 && firstPropertyId && firstRoomTypeId && firstRatePlanId) {
    const res2 = await prisma.reservation.create({
      data: {
        bookingReference: 'TS-DEMO-1002',
        userId: users['traveler@tripsphere.demo'],
        propertyId: firstPropertyId,
        roomTypeId: firstRoomTypeId,
        ratePlanId: firstRatePlanId,
        checkInDate: utcDateOffset(-10),
        checkOutDate: utcDateOffset(-8),
        nights: 2,
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        status: ReservationStatus.CANCELLED,
        currency: 'USD',
        subtotalMinor: 68000,
        discountMinor: 0,
        taxMinor: 7300,
        totalMinor: 75300,
        cancelFeeMinor: 0,
        cancellationReason: 'Travel schedule updated — free cancellation window.',
        cancelledAt: utcDateOffset(-15),
        guests: {
          create: [
            { firstName: 'Maya', lastName: 'Lin', email: 'traveler@tripsphere.demo', isPrimary: true },
          ],
        },
      },
    });

    const pmt2 = await prisma.payment.create({
      data: {
        reservationId: res2.id,
        provider: 'local_sandbox',
        providerPaymentId: 'pay_sandbox_demo_1002',
        amountMinor: 75300,
        currency: 'USD',
        status: PaymentStatus.REFUNDED,
        paymentMethod: 'SANDBOX_CARD',
      },
    });

    await prisma.refund.create({
      data: {
        reservationId: res2.id,
        paymentId: pmt2.id,
        amountMinor: 75300,
        penaltyMinor: 0,
        currency: 'USD',
        reason: 'Free cancellation within 24h policy window.',
        status: RefundStatus.PROCESSED,
        providerRefundId: 'ref_sandbox_demo_1002',
        processedBy: users['support@tripsphere.demo'],
        processedAt: utcDateOffset(-14),
      },
    });
  }

  console.log('✅ TripSphere seed complete!');
  console.log('   Demo accounts (Password: TripSphere@2026):');
  for (const u of demoUsers) {
    console.log(`   - [${u.role}] ${u.email}`);
  }
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
