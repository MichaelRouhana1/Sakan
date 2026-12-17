import { activityInputSchema } from '../listing-activity/activity-policy.js';
import { searchUnits } from '../search/unit-search.service.js';
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { ValidationError } from "../../lib/errors.js";
import { listingsService } from "./listings.service.js";
import { SIMILAR_RULES } from "./similar-listings.scoring.js";
import {
  listListingsQuerySchema,
  type CreateListingInput,
  type SetListingAvailabilityInput,
  type UpdateListingInput,
} from "./listings.schemas.js";
import {
  publicUrlForUpload,
  removeUploadedFiles,
  verifyAndFinalizeUploadedPhotos,
} from "./photos.storage.js";
import { priceGuideQuerySchema } from "./price-guide.js";
import { listingExpiryService } from "./listing-expiry.service.js";
import type {
  ListingExpiryDecisionInput,
  ListingRenewInput,
} from "./listing-expiry.schemas.js";

function clientIp(req: Request): string | undefined {
  const raw = req.ip || req.socket?.remoteAddress;
  if (!raw) return undefined;
  const ip = raw.replace(/^::ffff:/, "").trim();
  return ip || undefined;
}


function queryString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  // If somehow repeated keys arrive as string[], join so CSV parser still works.
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
    return value.join(",");
  }
  return undefined;
}

function parseListingUuid(raw: unknown): string {
  const parsed = z.uuid().safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError("Invalid listing id");
  }
  return parsed.data;
}

export class ListingsController {
  async priceGuide(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = priceGuideQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues.map((i) => i.message).join("; "));
      }
      res.json({ data: await listingsService.priceGuide(parsed.data) });
    } catch (err) {
      next(err);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = listListingsQuerySchema.safeParse({
        areas: queryString(req.query.areas),
        area: queryString(req.query.area),
        governorates: queryString(req.query.governorates),
        districts: queryString(req.query.districts),
        universitySlugs: queryString(req.query.universitySlugs),
        universitySlug: queryString(req.query.universitySlug),
        campusId: queryString(req.query.campusId),
        institutionSlug: queryString(req.query.institutionSlug),
        city: queryString(req.query.city),
        placeId: queryString(req.query.placeId),
        locationId: queryString(req.query.locationId),
        kind: queryString(req.query.kind),
        q: queryString(req.query.q),
        lat: queryString(req.query.lat),
        lng: queryString(req.query.lng),
        radiusKm: queryString(req.query.radiusKm),
        sort: queryString(req.query.sort),
        matcher: queryString(req.query.matcher),
        page: queryString(req.query.page),
        pageSize: queryString(req.query.pageSize),
        view: queryString(req.query.view),
        electricity: queryString(req.query.electricity),
        water: queryString(req.query.water),
        listingTypes: queryString(req.query.listingTypes),
        wifiIncluded: queryString(req.query.wifiIncluded),
        minRentUsd: queryString(req.query.minRentUsd),
        maxRentUsd: queryString(req.query.maxRentUsd),
        studentsOnly: queryString(req.query.studentsOnly),
        genderRestrictions: queryString(req.query.genderRestrictions),
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues.map((i) => i.message).join("; "),
        );
      }
      res.json(await searchUnits(parsed.data, queryString(req.query.promotionSession)));
    } catch (err) {
      next(err);
    }
  }

  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.listMine(req.user!.id);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async mineAnalytics(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.mineAnalytics(req.user!.id);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async listingAnalytics(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.listingAnalytics(
        req.user!.id,
        parseListingUuid(req.params.id),
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.getById(
        parseListingUuid(req.params.id),
        req.user?.id,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async listNearby(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.listNearby(parseListingUuid(req.params.id));
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async listSimilar(req: Request, res: Response, next: NextFunction) {
    try {
      const idResult = z.uuid().safeParse(req.params.id);
      if (!idResult.success) {
        throw new ValidationError("Invalid listing id");
      }
      const rawLimit = queryString(req.query.limit);
      let limit: number = SIMILAR_RULES.defaultLimit;
      if (rawLimit !== undefined && rawLimit.trim() !== "") {
        const parsedLimit = z.coerce
          .number()
          .int()
          .min(1)
          .max(SIMILAR_RULES.maxLimit)
          .safeParse(rawLimit);
        if (!parsedLimit.success) {
          throw new ValidationError(
            `limit must be an integer between 1 and ${SIMILAR_RULES.maxLimit}`,
          );
        }
        limit = parsedLimit.data;
      }
      const data = await listingsService.listSimilar(idResult.data, limit);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async listByIds(req: Request, res: Response, next: NextFunction) {
    try {
      const raw = queryString(req.query.ids)?.trim() ?? "";
      if (!raw) {
        res.json({ data: [] });
        return;
      }
      const parts = raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length > SIMILAR_RULES.maxLimit) {
        throw new ValidationError(
          `At most ${SIMILAR_RULES.maxLimit} listing ids are allowed`,
        );
      }
      const parsed = z.array(z.uuid()).safeParse(parts);
      if (!parsed.success) {
        throw new ValidationError("ids must be valid UUIDs");
      }
      const data = await listingsService.listByIds(parsed.data);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async homePopular(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.homePopular(10);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async homeAreas(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.homeAreas();
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async recordView(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.recordView(
        req.params.id as string,
        req.user,
        activityInputSchema.parse(req.body ?? {}),
        clientIp(req),
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async recordContactTap(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.recordContactTap(
        req.params.id as string,
        {
          userId: req.user?.id,
          ip: clientIp(req),
        },
        activityInputSchema.parse(req.body ?? {}),
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.create(
        req.user!.id,
        req.body as CreateListingInput,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }

  async setAvailability(req: Request, res: Response, next: NextFunction) {
    try {
      const body = req.body as SetListingAvailabilityInput;
      const data = await listingsService.setAvailability(
        req.user!.id,
        req.params.id as string,
        body.availability,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.update(
        req.user!,
        req.params.id as string,
        req.body as UpdateListingInput,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.remove(
        req.user!.id,
        req.params.id as string,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async archive(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingsService.archive(
        req.user!.id,
        req.params.id as string,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async expiryDecision(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingExpiryService.view(
        req.user!.id,
        req.params.id as string,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async decideExpiry(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingExpiryService.decide(
        req.user!.id,
        req.params.id as string,
        req.body as ListingExpiryDecisionInput,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async renew(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await listingExpiryService.renew(
        req.user!.id,
        req.params.id as string,
        req.body as ListingRenewInput,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async uploadPhotos(req: Request, res: Response, next: NextFunction) {
    const files = req.files as Express.Multer.File[] | undefined;
    try {
      if (!files || files.length === 0) {
        throw new ValidationError("At least one image file is required");
      }
      if (files.length > 15) {
        await removeUploadedFiles(files);
        throw new ValidationError("Maximum 15 images per upload");
      }

      const filenames = await verifyAndFinalizeUploadedPhotos(files);
      const urls = filenames.map((name) => publicUrlForUpload(name));

      res.status(201).json({
        data: {
          urls,
          photos: urls.map((url, index) => ({
            url,
            sortOrder: index,
          })),
        },
      });
    } catch (err) {
      await removeUploadedFiles(files);
      next(err);
    }
  }
}


export const listingsController = new ListingsController();
