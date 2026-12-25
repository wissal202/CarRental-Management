import { Router } from 'express';
import { getPool } from '../config/database.js';
const router = Router();
const select = `SELECT v.vehicle_id AS "VEHICLE_ID",v.registration_number AS "REGISTRATION_NUMBER",v.brand AS "BRAND",v.model AS "MODEL",v.model_year AS "MODEL_YEAR",v.color AS "COLOR",v.image_url AS "IMAGE_URL",v.status AS "STATUS",v.created_at AS "CREATED_AT",c.category_name AS "CATEGORY_NAME",c.daily_rate AS "DAILY_RATE" FROM vehicles v JOIN categories c ON c.category_id=v.category_id`;
const errCode = (e) => e?.code || 'UNKNOWN';
router.get('/', async (_req, res) => {
  try { const { rows } = await getPool().query(`${select} ORDER BY v.vehicle_id`); res.json({ data: rows, count: rows.length }); }
  catch (e) { console.error(`Failed to retrieve vehicles (${errCode(e)}).`); res.status(500).json({ error: { message: 'Unable to retrieve vehicles.' } }); }
});
router.post('/', async (req, res) => {
  const b = req.body ?? {};
  const brand = typeof b.brand === 'string' ? b.brand.trim() : '';
  const model = typeof b.model === 'string' ? b.model.trim() : '';
  const registrationNumber = typeof b.registrationNumber === 'string' ? b.registrationNumber.trim() : '';
  const categoryId = Number(b.categoryId), modelYear = Number(b.modelYear);
  const color = typeof b.color === 'string' ? b.color.trim() : '';
  const imageUrl = typeof b.imageUrl === 'string' ? b.imageUrl.trim() : '';
  if (!brand || brand.length > 60 || !model || model.length > 80 || !registrationNumber || registrationNumber.length > 30 || !Number.isInteger(categoryId) || categoryId < 1 || !Number.isInteger(modelYear) || modelYear < 1950 || modelYear > 2100 || color.length > 40 || imageUrl.length > 1000) return res.status(400).json({ error: { message: 'Check the required fields and their allowed values.' } });
  try {
    const pool = getPool();
    const category = await pool.query('SELECT category_id FROM categories WHERE category_id=$1', [categoryId]);
    if (!category.rowCount) return res.status(400).json({ error: { message: 'The selected vehicle category does not exist.' } });
    const inserted = await pool.query('INSERT INTO vehicles (category_id,registration_number,brand,model,model_year,color,image_url) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING vehicle_id', [categoryId, registrationNumber, brand, model, modelYear, color || null, imageUrl || null]);
    const { rows } = await pool.query(`${select} WHERE v.vehicle_id=$1`, [inserted.rows[0].vehicle_id]);
    res.status(201).json({ data: rows[0] ?? null, count: rows.length });
  } catch (e) {
    console.error(`Failed to create vehicle (${errCode(e)}).`);
    if (e.code === '23505') return res.status(409).json({ error: { message: 'A vehicle with this registration number already exists.' } });
    res.status(500).json({ error: { message: 'Unable to create vehicle.' } });
  }
});
export default router;
