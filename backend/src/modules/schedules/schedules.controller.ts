import type { NextFunction, Request, Response } from "express";
import { schedulesService } from "./schedules.service.js";
import type {
  CreateCourseInput,
  CreateScheduleInput,
  UpdateCourseInput,
  UpdateScheduleInput,
} from "./schedules.schemas.js";

export const schedulesController = {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await schedulesService.listSchedules(req.user!.id);
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  async getOne(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const schedule = await schedulesService.getSchedule(
        req.user!.id,
        String(req.params.scheduleId),
      );
      res.json({ schedule });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const schedule = await schedulesService.createSchedule(
        req.user!.id,
        req.body as CreateScheduleInput,
      );
      res.status(201).json({ schedule });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const schedule = await schedulesService.updateSchedule(
        req.user!.id,
        String(req.params.scheduleId),
        req.body as UpdateScheduleInput,
      );
      res.json({ schedule });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await schedulesService.deleteSchedule(
        req.user!.id,
        String(req.params.scheduleId),
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async createCourse(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await schedulesService.createCourse(
        req.user!.id,
        String(req.params.scheduleId),
        req.body as CreateCourseInput,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  async updateCourse(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await schedulesService.updateCourse(
        req.user!.id,
        String(req.params.scheduleId),
        String(req.params.courseId),
        req.body as UpdateCourseInput,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async removeCourse(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await schedulesService.deleteCourse(
        req.user!.id,
        String(req.params.scheduleId),
        String(req.params.courseId),
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
