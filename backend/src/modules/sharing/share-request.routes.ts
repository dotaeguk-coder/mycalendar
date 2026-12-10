import { Router } from 'express';
import * as controller from './share-request.controller.ts';

export const shareRequestRouter = Router();

shareRequestRouter.get('/', controller.list);
shareRequestRouter.post('/', controller.create);
shareRequestRouter.post('/:shareRequestId/approve', controller.approve);
shareRequestRouter.patch('/:shareRequestId', controller.updateCategories);
shareRequestRouter.post('/:shareRequestId/cancel', controller.changeStatus('cancel'));
shareRequestRouter.post('/:shareRequestId/reject', controller.changeStatus('reject'));
shareRequestRouter.post('/:shareRequestId/stop', controller.changeStatus('stop'));
shareRequestRouter.post('/:shareRequestId/unsubscribe', controller.changeStatus('unsubscribe'));
