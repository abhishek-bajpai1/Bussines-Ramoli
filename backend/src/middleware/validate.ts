import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const fieldErrors = formatZodErrors(result.error);
      const firstMessage = Object.values(fieldErrors)[0];
      res.status(400).json({
        error: firstMessage
          ? `Validation failed: ${firstMessage}`
          : 'Validation failed. Please review the highlighted fields.',
        fieldErrors,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

function formatZodErrors(error: ZodError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.') || 'root';
    if (!map[path]) {
      map[path] = issue.message;
    }
  }
  return map;
}
