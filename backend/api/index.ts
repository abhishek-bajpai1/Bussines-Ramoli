import type { Request, Response } from 'express';
import { createApp } from '../src/app';
import { connectDatabase } from '../src/config/db';

const app = createApp();

export default async function handler(req: Request, res: Response) {
  await connectDatabase();
  return app(req, res);
}
