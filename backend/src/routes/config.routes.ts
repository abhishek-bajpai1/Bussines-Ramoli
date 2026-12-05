import { Router } from 'express';
import {
  CONSTITUTION_RULES,
  DECLARATION_ITEMS,
  DECLARATION_VERSION,
  INDIAN_STATES,
  TURNOVER_BANDS,
} from '../config/constitutionRules';
import { env } from '../config/env';

const router = Router();

router.get('/constitutions', (_req, res) => {
  res.json({
    constitutions: Object.values(CONSTITUTION_RULES),
    turnoverBands: TURNOVER_BANDS,
    indianStates: INDIAN_STATES,
    declaration: {
      version: DECLARATION_VERSION,
      items: DECLARATION_ITEMS,
    },
    support: {
      email: env.supportEmail,
      phone: env.supportPhone,
    },
  });
});

export default router;
