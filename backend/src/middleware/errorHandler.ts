import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { env } from '../config/env';

export class AppError extends Error {
  public statusCode: number;
  public details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'File exceeds the maximum allowed size of 5 MB.' });
      return;
    }
    res.status(400).json({ error: 'File upload error. Please check your file and try again.' });
    return;
  }

  console.error('[error]', err);
  res.status(500).json({
    error: env.isDev && err instanceof Error
      ? `Internal server error: ${err.message}`
      : 'Something went wrong on our end. Please try again shortly.',
  });
}
