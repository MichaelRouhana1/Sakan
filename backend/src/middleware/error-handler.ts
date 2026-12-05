import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { AppError } from "../lib/errors.js";
import { SearchResolutionError } from '../modules/search/search-resolver.js';

function pgErrorCode(err: unknown): string | null {
  let cur: unknown = err;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i += 1) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === "string") return code;
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({ error: { message: err.issues.map(issue => issue.message).join('; '), code: 'VALIDATION_ERROR' } });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        message: err.message,
        code: err.code,
        ...(err instanceof SearchResolutionError ? {details:err.details} : {}),
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Each photo must be under 8MB"
        : err.code === "LIMIT_FILE_COUNT"
          ? "Maximum 15 photos per upload"
          : err.message;
    res.status(400).json({
      error: {
        message,
        code: "UPLOAD_ERROR",
      },
    });
    return;
  }

  if (err instanceof Error && /JPEG|PNG|WebP|HEIC/i.test(err.message)) {
    res.status(400).json({
      error: {
        message: err.message,
        code: "UPLOAD_ERROR",
      },
    });
    return;
  }

  if (pgErrorCode(err) === "22P02") {
    res.status(400).json({
      error: {
        message: "Invalid identifier format",
        code: "VALIDATION_ERROR",
      },
    });
    return;
  }

  if (process.env.NODE_ENV === "production") {
    const code = pgErrorCode(err);
    const name = err instanceof Error ? err.name : "UnknownError";
    console.error("Unhandled API error", {
      method: req.method,
      path: req.path,
      name,
      pgCode: code,
    });
  } else {
    const summary = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error("Unhandled API error:", req.method, req.path, summary);
  }

  res.status(500).json({
    error: {
      message: "Internal server error",
      code: "INTERNAL_ERROR",
    },
  });
}
