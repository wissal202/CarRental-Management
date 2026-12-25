import { Router } from 'express';
import { getPool } from '../config/database.js';
const router = Router();

router.get('/', async (_req, res) => {
  try {
    const { rows } = await getPool().query('SELECT category_id AS "CATEGORY_ID", category_name AS "CATEGORY_NAME", description AS "DESCRIPTION", daily_rate AS "DAILY_RATE" FROM categories ORDER BY category_name');
    res.json({ data: rows, count: rows.length });
  } catch (error) {
    console.error(`Failed to retrieve categories (${error?.code || 'UNKNOWN'}).`);
    res.status(500).json({ error: { message: 'Unable to retrieve vehicle categories.' } });
  }
});
export default router;
