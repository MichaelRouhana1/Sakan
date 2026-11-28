import { requireAuth } from '../../middleware/auth.js';
import { Router } from 'express';
import { searchController } from './search.controller.js';

export const searchRouter = Router();
searchRouter.get('/areas', (req, res, next) => searchController.areas(req, res, next));
searchRouter.get('/locations/tree', (req, res, next) => searchController.locationTree(req, res, next));
searchRouter.get('/locations/detect', (req, res, next) => searchController.detectLocation(req, res, next));
searchRouter.get('/locations', (req, res, next) => searchController.locations(req, res, next));
searchRouter.get('/suggest', (req, res, next) => searchController.suggest(req, res, next));
searchRouter.get('/recents', requireAuth, (req, res, next) => searchController.recents(req, res, next));
searchRouter.post('/recents', requireAuth, (req, res, next) => searchController.remember(req, res, next));
searchRouter.delete('/recents', requireAuth, (req, res, next) => searchController.clearRecents(req, res, next));
