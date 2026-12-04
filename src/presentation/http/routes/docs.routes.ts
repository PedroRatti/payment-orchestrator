import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';

import { openApiDocument } from '../docs/openapi';

export const docsRouter = Router();

docsRouter.use(swaggerUi.serve);
docsRouter.get(
  '/',
  swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'Payment Orchestrator API',
  }),
);
