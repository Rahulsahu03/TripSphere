import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  propertySearchSchema,
  createPropertySchema,
  enumerateStayNights,
  parseIsoDateOnly,
} from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { cacheGet, cacheSet, cacheDeletePattern } from '../lib/redis';
import { geocodeSandboxCity } from '../lib/sandboxProviders';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';

export const propertiesRouter = Router();

// GET /api/v1/properties/search — Filterable, sortable, paginated search with availability aggregation
propertiesRouter.get('/search', async (req, res, next) => {
  try {
    const query = propertySearchSchema.parse(req.query);
    const cacheKey = `search:${JSON.stringify(query)}`;
    const cached = await cacheGet<{ items: unknown[]; total: number }>(cacheKey);
    if (cached) {
      return sendSuccess(res, cached.items, 200, {
        page: query.page,
        limit: query.limit,
        total: cached.total,
      });
    }

    const where: Prisma.PropertyWhereInput = { status: 'ACTIVE' };

    if (query.destination && query.destination.trim()) {
      const term = query.destination.trim();
      where.OR = [
        { city: { contains: term, mode: 'insensitive' } },
        { country: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { state: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (query.propertyType) where.propertyType = query.propertyType;
    if (query.starRating) where.starRating = { gte: query.starRating };
    if (query.minGuestRating) where.guestRating = { gte: query.minGuestRating };

    const amenityCodes = query.amenities
      ? query.amenities.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      : [];

    if (amenityCodes.length > 0) {
      where.AND = amenityCodes.map((code) => ({
        amenities: { some: { amenity: { code } } },
      }));
    }

    const hasDates = Boolean(query.checkIn && query.checkOut);
    const nights = hasDates ? enumerateStayNights(query.checkIn!, query.checkOut!) : [];
    const nightDates = nights.map((d) => parseIsoDateOnly(d));

    const properties = await prisma.property.findMany({
      where,
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 5 },
        amenities: { include: { amenity: true } },
        roomTypes: {
          where: { isActive: true, maxOccupancy: { gte: Math.ceil(query.guests / query.rooms) } },
          include: hasDates
            ? {
                inventory: {
                  where: { date: { in: nightDates } },
                },
              }
            : undefined,
        },
      },
    });

    const enriched = properties
      .map((p) => {
        const eligibleRooms = p.roomTypes.filter((rt) => {
          if (!hasDates) return true;
          const inv = (rt as unknown as { inventory?: Array<{ totalRooms: number; reservedRooms: number; heldRooms: number; stopSell: boolean }> }).inventory ?? [];
          if (inv.length < nights.length) return false;
          return inv.every((day) => !day.stopSell && day.totalRooms - day.reservedRooms - day.heldRooms >= query.rooms);
        });

        const minPriceMinor =
          eligibleRooms.length > 0
            ? Math.min(...eligibleRooms.map((r) => r.basePriceMinor))
            : null;

        const minAvailable = hasDates && eligibleRooms.length > 0
          ? Math.min(
              ...eligibleRooms.map((rt) => {
                const inv = (rt as unknown as { inventory?: Array<{ totalRooms: number; reservedRooms: number; heldRooms: number }> }).inventory ?? [];
                return Math.min(...inv.map((d) => d.totalRooms - d.reservedRooms - d.heldRooms));
              })
            )
          : eligibleRooms.length;

        const pricePerNight = minPriceMinor !== null ? minPriceMinor / 100 : null;
        const stayNights = nights.length || 1;

        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          propertyType: p.propertyType,
          starRating: p.starRating,
          guestRating: Number(p.guestRating),
          reviewCount: p.reviewCount,
          address: p.address,
          city: p.city,
          state: p.state,
          country: p.country,
          latitude: p.latitude ? Number(p.latitude) : null,
          longitude: p.longitude ? Number(p.longitude) : null,
          isFeatured: p.isFeatured,
          isTrending: p.isTrending,
          images: p.images.map((i) => ({ url: i.url, caption: i.caption, isPrimary: i.isPrimary })),
          amenities: p.amenities.map((a) => ({ code: a.amenity.code, name: a.amenity.name, icon: a.amenity.icon })),
          pricePerNight,
          totalPrice: pricePerNight !== null ? Number((pricePerNight * stayNights * query.rooms).toFixed(2)) : null,
          nights: stayNights,
          availableRoomsCount: minAvailable,
          isAvailable: eligibleRooms.length > 0,
        };
      })
      .filter((p) => {
        if (!p.isAvailable || p.pricePerNight === null) return false;
        if (query.minPrice !== undefined && p.pricePerNight < query.minPrice) return false;
        if (query.maxPrice !== undefined && p.pricePerNight > query.maxPrice) return false;
        return true;
      });

    // Sorting & ranking
    enriched.sort((a, b) => {
      switch (query.sortBy) {
        case 'price_asc':
          return (a.pricePerNight ?? 0) - (b.pricePerNight ?? 0);
        case 'price_desc':
          return (b.pricePerNight ?? 0) - (a.pricePerNight ?? 0);
        case 'rating_desc':
          return b.guestRating - a.guestRating;
        case 'stars_desc':
          return b.starRating - a.starRating || b.guestRating - a.guestRating;
        case 'recommended':
        default: {
          // Composite recommendation score: rating (40%), reviews (25%), featured (15%), value (20%)
          const scoreA = a.guestRating * 4 + Math.min(a.reviewCount / 100, 10) * 2.5 + (a.isFeatured ? 6 : 0) - (a.pricePerNight ?? 0) / 200;
          const scoreB = b.guestRating * 4 + Math.min(b.reviewCount / 100, 10) * 2.5 + (b.isFeatured ? 6 : 0) - (b.pricePerNight ?? 0) / 200;
          return scoreB - scoreA;
        }
      }
    });

    const total = enriched.length;
    const start = (query.page - 1) * query.limit;
    const paged = enriched.slice(start, start + query.limit);

    await cacheSet(cacheKey, { items: paged, total }, 60);
    return sendSuccess(res, paged, 200, { page: query.page, limit: query.limit, total });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/properties/destinations — Popular destination aggregates
propertiesRouter.get('/destinations', async (_req, res, next) => {
  try {
    const grouped = await prisma.property.groupBy({
      by: ['city', 'country'],
      where: { status: 'ACTIVE' },
      _count: { id: true },
      _avg: { guestRating: true },
    });

    const destImages: Record<string, string> = {
      Paris: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800&q=80',
      Tokyo: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=800&q=80',
      Bali: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&q=80',
      Santorini: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=800&q=80',
      'New York': 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=800&q=80',
      London: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800&q=80',
      Dubai: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&q=80',
      Barcelona: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?w=800&q=80',
      Zermatt: 'https://images.unsplash.com/photo-1519449556851-5720b33024e7?w=800&q=80',
      Kyoto: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&q=80',
    };

    const data = grouped.map((g) => ({
      city: g.city,
      country: g.country,
      propertyCount: g._count.id,
      avgRating: Number((Number(g._avg.guestRating ?? 8.5)).toFixed(1)),
      imageUrl: destImages[g.city] ?? 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=80',
    }));

    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/properties/amenities
propertiesRouter.get('/amenities', async (_req, res, next) => {
  try {
    const amenities = await prisma.amenity.findMany({ orderBy: { name: 'asc' } });
    return sendSuccess(res, amenities);
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/properties/managed — Property manager's own properties
propertiesRouter.get('/managed', authenticate, authorize('PROPERTY_MANAGER', 'ADMIN'), async (req, res, next) => {
  try {
    const where: Prisma.PropertyWhereInput =
      req.user!.role === 'ADMIN' ? {} : { managerId: req.user!.id };

    const items = await prisma.property.findMany({
      where,
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        roomTypes: { include: { ratePlans: true } },
        _count: { select: { reservations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/properties — Public list
propertiesRouter.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
    const featured = req.query.featured === 'true';
    const trending = req.query.trending === 'true';

    const where: Prisma.PropertyWhereInput = { status: 'ACTIVE' };
    if (featured) where.isFeatured = true;
    if (trending) where.isTrending = true;

    const [total, items] = await Promise.all([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          images: { orderBy: { sortOrder: 'asc' }, take: 3 },
          amenities: { include: { amenity: true } },
          roomTypes: { where: { isActive: true }, select: { basePriceMinor: true, currency: true } },
        },
        orderBy: [{ isFeatured: 'desc' }, { guestRating: 'desc' }],
      }),
    ]);

    const mapped = items.map((p) => ({
      ...p,
      guestRating: Number(p.guestRating),
      latitude: p.latitude ? Number(p.latitude) : null,
      longitude: p.longitude ? Number(p.longitude) : null,
      amenities: p.amenities.map((a) => a.amenity),
      pricePerNight:
        p.roomTypes.length > 0
          ? Math.min(...p.roomTypes.map((r) => r.basePriceMinor)) / 100
          : 0,
    }));

    return sendSuccess(res, mapped, 200, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/properties/:idOrSlug — Full property details with date-aware availability
propertiesRouter.get('/:idOrSlug', async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined;
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined;
    const rooms = Math.max(1, Number(req.query.rooms ?? 1));

    const hasDates = Boolean(checkIn && checkOut && checkOut > checkIn);
    const nights = hasDates ? enumerateStayNights(checkIn!, checkOut!) : [];
    const nightDates = nights.map((d) => parseIsoDateOnly(d));

    const property = await prisma.property.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        amenities: { include: { amenity: true } },
        cancellationPolicy: true,
        roomTypes: {
          where: { isActive: true },
          include: {
            ratePlans: {
              where: { isActive: true },
              include: { cancellationPolicy: true },
            },
            inventory: hasDates ? { where: { date: { in: nightDates } } } : { take: 7, orderBy: { date: 'asc' } },
          },
        },
      },
    });

    if (!property) {
      throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
    }

    const roomTypes = property.roomTypes.map((rt) => {
      const inv = rt.inventory;
      let minAvailable = 0;
      let isAvailable = false;

      if (hasDates) {
        if (inv.length === nights.length && inv.every((d) => !d.stopSell)) {
          minAvailable = Math.min(...inv.map((d) => d.totalRooms - d.reservedRooms - d.heldRooms));
          isAvailable = minAvailable >= rooms;
        }
      } else {
        minAvailable = inv.length > 0 ? Math.min(...inv.map((d) => d.totalRooms - d.reservedRooms - d.heldRooms)) : 0;
        isAvailable = minAvailable > 0;
      }

      return {
        id: rt.id,
        name: rt.name,
        code: rt.code,
        description: rt.description,
        bedConfiguration: rt.bedConfiguration,
        sizeSqm: rt.sizeSqm,
        maxOccupancy: rt.maxOccupancy,
        maxAdults: rt.maxAdults,
        maxChildren: rt.maxChildren,
        basePriceMinor: rt.basePriceMinor,
        basePrice: rt.basePriceMinor / 100,
        currency: rt.currency,
        amenities: rt.amenities,
        images: rt.images,
        availableRooms: Math.max(0, minAvailable),
        isAvailable,
        ratePlans: rt.ratePlans.map((rp) => ({
          id: rp.id,
          name: rp.name,
          code: rp.code,
          description: rp.description,
          includesBreakfast: rp.includesBreakfast,
          isRefundable: rp.isRefundable,
          priceModifierPct: Number(rp.priceModifierPct),
          adjustedNightlyPrice: Number(
            ((rt.basePriceMinor / 100) * (1 + Number(rp.priceModifierPct) / 100)).toFixed(2)
          ),
          cancellationPolicy: rp.cancellationPolicy,
        })),
      };
    });

    return sendSuccess(res, {
      ...property,
      guestRating: Number(property.guestRating),
      latitude: property.latitude ? Number(property.latitude) : null,
      longitude: property.longitude ? Number(property.longitude) : null,
      amenities: property.amenities.map((a) => a.amenity),
      roomTypes,
      nights: nights.length || 1,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/properties — Create property (Property Manager / Admin)
propertiesRouter.post('/', authenticate, authorize('PROPERTY_MANAGER', 'ADMIN'), async (req, res, next) => {
  try {
    const input = createPropertySchema.parse(req.body);
    const slug =
      input.slug ??
      `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const coords =
      input.latitude !== undefined && input.longitude !== undefined
        ? { lat: input.latitude, lng: input.longitude }
        : geocodeSandboxCity(input.city);

    const created = await prisma.property.create({
      data: {
        managerId: req.user!.id,
        name: input.name,
        slug,
        description: input.description,
        propertyType: input.propertyType,
        starRating: input.starRating,
        address: input.address,
        city: input.city,
        state: input.state,
        country: input.country,
        postalCode: input.postalCode,
        latitude: coords.lat,
        longitude: coords.lng,
        checkInTime: input.checkInTime,
        checkOutTime: input.checkOutTime,
        status: 'ACTIVE',
      },
    });

    await cacheDeletePattern('search:*');
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'PROPERTY_CREATED',
        resourceType: 'PROPERTY',
        resourceId: created.id,
        requestId: req.requestId,
        afterState: { name: created.name, city: created.city },
      },
    });

    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/properties/:id — Update property with ownership enforcement
propertiesRouter.patch('/:id', authenticate, authorize('PROPERTY_MANAGER', 'ADMIN'), async (req, res, next) => {
  try {
    const existing = await prisma.property.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');

    if (req.user!.role === 'PROPERTY_MANAGER' && existing.managerId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only edit your own assigned properties.');
    }

    const { name, description, status, starRating, checkInTime, checkOutTime } = req.body ?? {};
    const updated = await prisma.property.update({
      where: { id: existing.id },
      data: {
        ...(name ? { name } : {}),
        ...(description ? { description } : {}),
        ...(status ? { status } : {}),
        ...(starRating ? { starRating: Number(starRating) } : {}),
        ...(checkInTime ? { checkInTime } : {}),
        ...(checkOutTime ? { checkOutTime } : {}),
      },
    });

    await cacheDeletePattern('search:*');
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/v1/properties/:id — Archive property (soft delete)
propertiesRouter.delete('/:id', authenticate, authorize('PROPERTY_MANAGER', 'ADMIN'), async (req, res, next) => {
  try {
    const existing = await prisma.property.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');

    if (req.user!.role === 'PROPERTY_MANAGER' && existing.managerId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only archive your own assigned properties.');
    }

    const archived = await prisma.property.update({
      where: { id: existing.id },
      data: { status: 'ARCHIVED' },
    });

    await cacheDeletePattern('search:*');
    return sendSuccess(res, archived);
  } catch (err) {
    return next(err);
  }
});
