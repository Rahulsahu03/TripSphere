import { z } from 'zod';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const registerSchema = z.object({
  email: z.string().email('Please provide a valid email address').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  firstName: z.string().min(1, 'First name is required').max(100).trim(),
  lastName: z.string().min(1, 'Last name is required').max(100).trim(),
  phone: z.string().max(30).optional(),
  role: z.enum(['TRAVELER', 'PROPERTY_MANAGER']).optional().default('TRAVELER'),
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const propertySearchSchema = z
  .object({
    destination: z.string().max(120).optional(),
    checkIn: isoDateSchema.optional(),
    checkOut: isoDateSchema.optional(),
    guests: z.coerce.number().int().min(1).max(20).optional().default(2),
    rooms: z.coerce.number().int().min(1).max(10).optional().default(1),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    starRating: z.coerce.number().int().min(1).max(5).optional(),
    minGuestRating: z.coerce.number().min(0).max(10).optional(),
    propertyType: z
      .enum(['HOTEL', 'RESORT', 'BOUTIQUE', 'VILLA', 'APARTMENT', 'LODGE'])
      .optional(),
    amenities: z.string().optional(),
    sortBy: z
      .enum(['recommended', 'price_asc', 'price_desc', 'rating_desc', 'stars_desc'])
      .optional()
      .default('recommended'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(12),
  })
  .refine(
    (d) => {
      if (d.checkIn && d.checkOut) {
        return d.checkOut > d.checkIn;
      }
      return true;
    },
    { message: 'Check-out date must be after check-in date', path: ['checkOut'] }
  );

export const createHoldSchema = z
  .object({
    roomTypeId: z.string().min(1, 'Room type is required'),
    ratePlanId: z.string().min(1, 'Rate plan is required'),
    checkIn: isoDateSchema,
    checkOut: isoDateSchema,
    roomsCount: z.number().int().min(1).max(10).default(1),
    adultsCount: z.number().int().min(1).max(20).default(2),
    childrenCount: z.number().int().min(0).max(10).default(0),
    discountCode: z.string().max(40).optional(),
  })
  .refine((d) => d.checkOut > d.checkIn, {
    message: 'Check-out date must be strictly after check-in date',
    path: ['checkOut'],
  });

export const guestDetailSchema = z.object({
  firstName: z.string().min(1).max(100).trim(),
  lastName: z.string().min(1).max(100).trim(),
  email: z.string().email().max(255),
  phone: z.string().max(30).optional(),
  specialRequests: z.string().max(500).optional(),
  isPrimary: z.boolean().optional().default(false),
});

export const confirmBookingSchema = z.object({
  holdId: z.string().min(1, 'Hold ID is required'),
  idempotencyKey: z.string().min(8, 'Idempotency key must be at least 8 characters').max(128),
  guests: z.array(guestDetailSchema).min(1, 'At least one guest is required'),
  specialRequests: z.string().max(1000).optional(),
  paymentSimulation: z
    .enum(['SUCCEED', 'FAIL_DECLINED', 'FAIL_TIMEOUT', 'DUPLICATE_CALLBACK'])
    .optional()
    .default('SUCCEED'),
});

export const cancelBookingSchema = z.object({
  reason: z.string().min(3).max(500).optional().default('Cancelled by traveler'),
});

export const createPropertySchema = z.object({
  name: z.string().min(3).max(150).trim(),
  slug: z.string().min(3).max(160).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().min(20).max(3000),
  propertyType: z.enum(['HOTEL', 'RESORT', 'BOUTIQUE', 'VILLA', 'APARTMENT', 'LODGE']),
  starRating: z.number().int().min(1).max(5),
  address: z.string().min(5).max(300),
  city: z.string().min(2).max(100),
  state: z.string().max(100).optional(),
  country: z.string().min(2).max(100),
  postalCode: z.string().max(20).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/).default('15:00'),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/).default('11:00'),
  amenityIds: z.array(z.string()).optional(),
});

export const updateInventorySchema = z
  .object({
    roomTypeId: z.string().min(1),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    totalRooms: z.number().int().min(0).max(500),
    priceOverride: z.number().positive().optional().nullable(),
    stopSell: z.boolean().optional(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  });

export const newsletterSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export const createSupportTicketSchema = z.object({
  reservationId: z.string().optional(),
  subject: z.string().min(5).max(200),
  description: z.string().min(10).max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
});
