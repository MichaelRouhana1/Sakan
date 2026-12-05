import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { creditsActionRateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { creditsController } from "./credits.controller.js";
import { createPurchaseSchema, mockCompleteSchema } from "./credits.schemas.js";
import { isWhishMockMode } from "./whish.service.js";
import { getCreditCatalog } from '../../config/promotion-catalog.js';
import { db } from '../../db/index.js';
import { ensurePromotionWallet } from './promotion-wallet.js';

export const creditsRouter = Router();
creditsRouter.get('/catalog', (_req,res)=>res.json({data:getCreditCatalog()}));
creditsRouter.get('/balance',requireAuth,async(req,res,next)=>{try{res.json({data:await db.transaction(tx=>ensurePromotionWallet(tx,req.user!.id))});}catch(error){next(error);}});

creditsRouter.post(
  "/purchase",
  requireAuth,
  creditsActionRateLimit,
  validate(createPurchaseSchema),
  (req, res, next) => creditsController.createPurchase(req, res, next),
);

creditsRouter.get("/whish/callback/success", creditsActionRateLimit, (req, res, next) =>
  creditsController.providerCallback(req, res, next),
);
creditsRouter.post("/whish/callback/success", creditsActionRateLimit, (req, res, next) =>
  creditsController.providerCallback(req, res, next),
);
creditsRouter.get("/whish/callback/failure", creditsActionRateLimit, (req, res, next) =>
  creditsController.providerCallback(req, res, next),
);
creditsRouter.post("/whish/callback/failure", creditsActionRateLimit, (req, res, next) =>
  creditsController.providerCallback(req, res, next),
);

if (process.env.NODE_ENV !== "production" && isWhishMockMode()) {
  creditsRouter.get("/whish/mock/checkout", creditsActionRateLimit, (req, res, next) =>
    creditsController.mockCheckout(req, res, next),
  );
  creditsRouter.post(
    "/whish/mock/complete",
    creditsActionRateLimit,
    validate(mockCompleteSchema),
    (req, res, next) => creditsController.mockComplete(req, res, next),
  );
}

creditsRouter.post(
  "/:referenceId/confirm",
  requireAuth,
  creditsActionRateLimit,
  (req, res, next) => creditsController.confirmByReference(req, res, next),
);

creditsRouter.get("/:referenceId", requireAuth, creditsActionRateLimit, (req, res, next) =>
  creditsController.getByReference(req, res, next),
);
