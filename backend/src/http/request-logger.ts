import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// S-11: 헤더·본문·쿼리 값·토큰은 남기지 않는다.
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.on('finish', () => {
    console.log(
      JSON.stringify({
        type: 'request',
        time: new Date().toISOString(),
        requestId,
        userId: req.userId ?? null,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs: Math.round(Number(process.hrtime.bigint() - start) / 1e6),
      }),
    );
  });
  next();
}
