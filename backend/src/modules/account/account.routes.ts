import { Router } from 'express';
import * as controller from './account.controller.ts';

export const accountRouter = Router();
accountRouter.delete('/', controller.remove);
