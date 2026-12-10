import { Router } from 'express';
import * as controller from './category.controller.ts';

export const categoryRouter = Router();

categoryRouter.get('/', controller.list);
categoryRouter.post('/', controller.create);
categoryRouter.patch('/:categoryId', controller.rename);
categoryRouter.delete('/:categoryId', controller.remove);
