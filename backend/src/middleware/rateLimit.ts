import rateLimit, { Store, IncrementResponse, Options } from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { RateLimitEntry } from '../models/RateLimitEntry';

/**
 * Distributed Rate-Limit Store for serverless deployments (Vercel):
 * 1. Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set.
 * 2. Otherwise uses MongoDB Atlas atomic counters with TTL expiry when DB is connected.
 * 3. Falls back to in-memory Map when offline (e.g., unit tests).
 */
export class DistributedRateLimitStore implements Store {
  private windowMs = 15 * 60 * 1000;
  public prefix: string;
  private memoryStore = new Map<string, { totalHits: number; resetTime: number }>();

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private get hasUpstash(): boolean {
    return Boolean(env.upstashRedisUrl && env.upstashRedisToken);
  }

  private fullKey(key: string): string {
    return `rl:${this.prefix}:${key}`;
  }

  async increment(key: string): Promise<IncrementResponse> {
    const namespaced = this.fullKey(key);

    if (this.hasUpstash) {
      try {
        return await this.incrementUpstash(namespaced);
      } catch {
        // Fall through gracefully if Upstash is temporarily unreachable
      }
    }

    if (mongoose.connection.readyState === 1) {
      try {
        return await this.incrementMongo(namespaced);
      } catch {
        // Fall through gracefully to memory if MongoDB fails
      }
    }

    return this.incrementMemory(namespaced);
  }

  async decrement(key: string): Promise<void> {
    const namespaced = this.fullKey(key);
    if (this.hasUpstash) {
      await this.upstashCommand(['DECR', namespaced]).catch(() => null);
      return;
    }
    if (mongoose.connection.readyState === 1) {
      await RateLimitEntry.updateOne(
        { key: namespaced, totalHits: { $gt: 0 } },
        { $inc: { totalHits: -1 } }
      ).catch(() => null);
      return;
    }
    const existing = this.memoryStore.get(namespaced);
    if (existing && existing.totalHits > 0) {
      existing.totalHits -= 1;
    }
  }

  async resetKey(key: string): Promise<void> {
    const namespaced = this.fullKey(key);
    if (this.hasUpstash) {
      await this.upstashCommand(['DEL', namespaced]).catch(() => null);
      return;
    }
    if (mongoose.connection.readyState === 1) {
      await RateLimitEntry.deleteOne({ key: namespaced }).catch(() => null);
      return;
    }
    this.memoryStore.delete(namespaced);
  }

  private async upstashCommand(cmd: Array<string | number>): Promise<unknown> {
    const url = `${env.upstashRedisUrl.replace(/\/$/, '')}/pipeline`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.upstashRedisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([cmd]),
    });
    if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
    const data = (await res.json()) as Array<{ result: unknown }>;
    return data[0]?.result;
  }

  private async incrementUpstash(key: string): Promise<IncrementResponse> {
    const url = `${env.upstashRedisUrl.replace(/\/$/, '')}/pipeline`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.upstashRedisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['PTTL', key],
      ]),
    });

    if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
    const data = (await res.json()) as Array<{ result: number }>;
    const totalHits = Number(data[0]?.result || 1);
    let pttl = Number(data[1]?.result ?? -1);

    if (totalHits === 1 || pttl < 0) {
      await this.upstashCommand(['PEXPIRE', key, this.windowMs]);
      pttl = this.windowMs;
    }

    return {
      totalHits,
      resetTime: new Date(Date.now() + pttl),
    };
  }

  private async incrementMongo(key: string): Promise<IncrementResponse> {
    const now = new Date();
    const nextReset = new Date(now.getTime() + this.windowMs);

    // Clear expired window entry if TTL monitor hasn't purged it yet
    await RateLimitEntry.deleteOne({ key, resetTime: { $lte: now } });

    const doc = await RateLimitEntry.findOneAndUpdate(
      { key },
      {
        $inc: { totalHits: 1 },
        $setOnInsert: { resetTime: nextReset },
      },
      { upsert: true, new: true }
    );

    return {
      totalHits: doc.totalHits,
      resetTime: doc.resetTime,
    };
  }

  private incrementMemory(key: string): IncrementResponse {
    const now = Date.now();
    const existing = this.memoryStore.get(key);
    if (!existing || existing.resetTime <= now) {
      const entry = { totalHits: 1, resetTime: now + this.windowMs };
      this.memoryStore.set(key, entry);
      return { totalHits: 1, resetTime: new Date(entry.resetTime) };
    }
    existing.totalHits += 1;
    return { totalHits: existing.totalHits, resetTime: new Date(existing.resetTime) };
  }
}

export function getActiveRateLimitBackend(): string {
  if (env.upstashRedisUrl && env.upstashRedisToken) return 'Upstash Redis (distributed)';
  return 'MongoDB Atlas TTL (distributed)';
}

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  store: new DistributedRateLimitStore('general'),
  message: { error: 'Too many requests. Please try again shortly.' },
});

export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  store: new DistributedRateLimitStore('auth'),
  message: { error: 'Too many authentication requests. Please wait a few minutes before retrying.' },
});

export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: new DistributedRateLimitStore('upload'),
  message: { error: 'Upload rate limit exceeded. Please wait before uploading more files.' },
});
