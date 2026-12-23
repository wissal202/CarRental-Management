import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

router.get('/', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `SELECT CATEGORY_ID AS CATEGORY_ID,
              CATEGORY_NAME AS CATEGORY_NAME,
              DESCRIPTION AS DESCRIPTION,
              DAILY_RATE AS DAILY_RATE
       FROM CARRENTAL_OWNER.CATEGORIES
       ORDER BY CATEGORY_NAME`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    const categories = result.rows ?? [];
    response.json({ data: categories, count: categories.length });
  } catch (error) {
    console.error(`Failed to retrieve categories (${safeErrorCode(error)}).`);
    response.status(500).json({ error: { message: 'Unable to retrieve vehicle categories.' } });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (error) {
        console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`);
      }
    }
  }
});

export default router;
