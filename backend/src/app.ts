import cookieParser from 'cookie-parser';
import cors from 'cors';
import { readFileSync } from 'node:fs';
import express, { Router } from 'express';
import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { z } from 'zod';
import { config } from './config.ts';
import { authenticate } from './http/authenticate.ts';
import { healthRouter } from './http/health.ts';
import { errorHandler, notFoundHandler } from './http/error-handler.ts';
import { requestLogger } from './http/request-logger.ts';
import { requireTimezone } from './http/timezone.ts';
import { accountRouter } from './modules/account/account.routes.ts';
import { authRouter } from './modules/identity/auth.routes.ts';
import { shareRequestRouter } from './modules/sharing/share-request.routes.ts';
import { categoryRouter } from './modules/scheduling/category.routes.ts';
import { occurrenceRouter, scheduleRouter } from './modules/scheduling/schedule.routes.ts';

export interface CreateAppOptions {
  testRouter?: Router; // 테스트 전용: 보호 구역 마지막(404 직전)에 붙는다
}

z.config(z.locales.ko());

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  app.use(requestLogger);
  // 문자열 origin은 항상 헤더를 붙이므로 배열로 넘긴다(S-06).
  app.use(cors({ origin: [config.corsOrigin], credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  const api = Router();
  api.use('/health', healthRouter); // 인증·타임존 헤더 없이 접근(모니터링용)
  api.use('/auth', authRouter);
  api.use(authenticate, requireTimezone);
  api.use('/account', accountRouter);
  api.use('/categories', categoryRouter);
  api.use('/schedules', scheduleRouter);
  api.use('/occurrences', occurrenceRouter);
  api.use('/share-requests', shareRequestRouter);
  if (options.testRouter) api.use(options.testRouter);
  app.use('/api/v1', api);

  // 개발·테스트에서만 Swagger UI 노출(명세는 swagger.yaml을 그대로 읽는다).
  if (!config.isProduction) {
    const spec = parse(readFileSync(new URL('../swagger.yaml', import.meta.url), 'utf8'));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

// Vercel은 이 파일을 진입점으로 잡고 기본 내보내기(Express 앱)를 요청 핸들러로 쓴다. 로컬 실행은 server.ts가 맡는다.
export default createApp();
