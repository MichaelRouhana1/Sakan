import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { schedulesController } from "./schedules.controller.js";
import {
  courseIdParamSchema,
  createCourseSchema,
  createScheduleSchema,
  scheduleIdParamSchema,
  updateCourseSchema,
  updateScheduleSchema,
} from "./schedules.schemas.js";

export const schedulesRouter = Router();

schedulesRouter.use(requireAuth);

schedulesRouter.get("/", (req, res, next) =>
  schedulesController.list(req, res, next),
);

schedulesRouter.post("/", validate(createScheduleSchema), (req, res, next) =>
  schedulesController.create(req, res, next),
);

schedulesRouter.get(
  "/:scheduleId",
  validate(scheduleIdParamSchema, "params"),
  (req, res, next) => schedulesController.getOne(req, res, next),
);

schedulesRouter.patch(
  "/:scheduleId",
  validate(scheduleIdParamSchema, "params"),
  validate(updateScheduleSchema),
  (req, res, next) => schedulesController.update(req, res, next),
);

schedulesRouter.delete(
  "/:scheduleId",
  validate(scheduleIdParamSchema, "params"),
  (req, res, next) => schedulesController.remove(req, res, next),
);

schedulesRouter.post(
  "/:scheduleId/courses",
  validate(scheduleIdParamSchema, "params"),
  validate(createCourseSchema),
  (req, res, next) => schedulesController.createCourse(req, res, next),
);

schedulesRouter.patch(
  "/:scheduleId/courses/:courseId",
  validate(courseIdParamSchema, "params"),
  validate(updateCourseSchema),
  (req, res, next) => schedulesController.updateCourse(req, res, next),
);

schedulesRouter.delete(
  "/:scheduleId/courses/:courseId",
  validate(courseIdParamSchema, "params"),
  (req, res, next) => schedulesController.removeCourse(req, res, next),
);
