import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '../../lib/errors.js';
import {
  searchDetectLocationQuerySchema,
  searchLocationsQuerySchema,
  searchRecentSchema,
  searchSuggestQuerySchema,
} from './search.schemas.js';
import { searchService } from './search.service.js';
import { searchRecentsService } from './search-recents.service.js';

export class SearchController {
  async recents(req: Request, res: Response, next: NextFunction) {
    try {
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ data: await searchRecentsService.list(req.user!.id) });
    } catch (error) {
      next(error);
    }
  }

  async remember(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = searchRecentSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError('Choose a valid search destination');
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ data: await searchRecentsService.remember(req.user!.id, parsed.data) });
    } catch (error) {
      next(error);
    }
  }

  async clearRecents(req: Request, res: Response, next: NextFunction) {
    try {
      await searchRecentsService.clear(req.user!.id);
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  }

  async areas(_req: Request, res: Response, next: NextFunction) {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({ data: await searchService.listAreas() });
    } catch (error) {
      next(error);
    }
  }

  async locationTree(_req: Request, res: Response, next: NextFunction) {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({ data: await searchService.locationTree() });
    } catch (error) {
      next(error);
    }
  }

  async locations(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = searchLocationsQuerySchema.safeParse({
        scope: req.query.scope,
        q: req.query.q ?? '',
        limit: req.query.limit,
        offset: req.query.offset,
        canonicalArea: req.query.canonicalArea,
        districtId: req.query.districtId,
        governorateId: req.query.governorateId,
      });
      if (!parsed.success) throw new ValidationError(parsed.error.issues.map(i => i.message).join('; '));
      res.setHeader('Cache-Control', parsed.data.q ? 'no-store' : 'public, max-age=60');
      res.json({ data: await searchService.listLocations(parsed.data) });
    } catch (error) {
      next(error);
    }
  }

  async detectLocation(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = searchDetectLocationQuerySchema.safeParse({
        lat: req.query.lat,
        lng: req.query.lng,
      });
      if (!parsed.success) throw new ValidationError(parsed.error.issues.map(i => i.message).join('; '));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ data: await searchService.detectLocation(parsed.data.lat, parsed.data.lng) });
    } catch (error) {
      next(error);
    }
  }

  async suggest(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = searchSuggestQuerySchema.safeParse({ q: req.query.q ?? '', limit: req.query.limit });
      if (!parsed.success) throw new ValidationError(parsed.error.issues.map(i => i.message).join('; '));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ data: await searchService.suggest(parsed.data.q, parsed.data.limit) });
    } catch (error) {
      next(error);
    }
  }
}

export const searchController = new SearchController();
