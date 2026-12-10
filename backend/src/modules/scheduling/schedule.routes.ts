import { Router } from 'express';
import * as controller from './schedule.controller.ts';

export const scheduleRouter = Router();
scheduleRouter.get('/', controller.list);
scheduleRouter.post('/', controller.create);
scheduleRouter.get('/:scheduleId', controller.get);
scheduleRouter.patch('/:scheduleId', controller.update);
scheduleRouter.delete('/:scheduleId', controller.remove);

export const occurrenceRouter = Router();
occurrenceRouter.get('/', controller.listOccurrences);
