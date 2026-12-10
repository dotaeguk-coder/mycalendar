import { Router } from 'express';
import { loginRateLimit } from '../../http/login-rate-limit.ts';
import * as controller from './auth.controller.ts';

export const authRouter = Router();

authRouter.post('/signup', controller.signup);
authRouter.post('/login', loginRateLimit, controller.login);
authRouter.post('/refresh', controller.refresh);
authRouter.post('/logout', controller.logout);
