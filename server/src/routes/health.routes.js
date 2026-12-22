import { Router } from 'express';
import { getDbState } from '../config/db.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', db: getDbState() });
});

export default router;
