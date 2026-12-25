import { Router } from 'express';
import { getPool, withTransaction } from '../config/database.js';
const router = Router();
const detail = `SELECT r.rental_id AS "RENTAL_ID",r.client_id AS "CLIENT_ID",r.vehicle_id AS "VEHICLE_ID",r.start_date AS "START_DATE",r.end_date AS "END_DATE",r.actual_return_date AS "ACTUAL_RETURN_DATE",r.daily_rate AS "DAILY_RATE",r.total_amount AS "TOTAL_AMOUNT",r.status AS "STATUS",r.created_at AS "CREATED_AT",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME",v.brand AS "VEHICLE_BRAND",v.model AS "VEHICLE_MODEL",v.registration_number AS "VEHICLE_REGISTRATION_NUMBER" FROM rentals r JOIN clients c ON c.client_id=r.client_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id`;
const validId = (x) => Number.isSafeInteger(Number(x)) && Number(x) > 0;
const iso = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`)) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;
const fail = (res, error, action) => { console.error(`Failed to ${action} (${error?.code || error?.message || 'UNKNOWN'}).`); const map = { VEHICLE_MISSING: [404, 'The selected vehicle was not found.'], VEHICLE_UNAVAILABLE: [409, 'The selected vehicle is not available.'], RENTAL_MISSING: [404, 'The rental was not found.'], RENTAL_INACTIVE: [409, 'Only an active rental can be returned.'], '23503': [400, 'The selected client or vehicle was not found.'] }; const [status, message] = map[error.code] || [500, 'Unable to complete the rental operation.']; res.status(status).json({ error: { message } }); };
async function find(client, id) { const { rows } = await client.query(`${detail} WHERE r.rental_id=$1`, [id]); return rows[0] ?? null; }
router.get('/', async (_req, res) => { try { const { rows } = await getPool().query(`${detail} ORDER BY r.created_at DESC,r.rental_id DESC`); res.json({ data: rows, count: rows.length }); } catch (e) { fail(res, e, 'retrieve rentals'); } });
router.post('/', async (req, res) => {
  const { clientId, vehicleId, startDate, endDate } = req.body ?? {};
  if (!validId(clientId) || !validId(vehicleId) || !iso(startDate) || !iso(endDate) || endDate <= startDate) return res.status(400).json({ error: { message: 'Provide valid client and vehicle IDs, and an end date after the start date (YYYY-MM-DD).' } });
  try {
    const rentalId = await withTransaction(async (db) => {
      const vehicle = await db.query('SELECT v.vehicle_id,v.status,c.daily_rate FROM vehicles v JOIN categories c ON c.category_id=v.category_id WHERE v.vehicle_id=$1 FOR UPDATE OF v', [Number(vehicleId)]);
      if (!vehicle.rowCount) { const e = new Error(); e.code = 'VEHICLE_MISSING'; throw e; }
      if (vehicle.rows[0].status !== 'AVAILABLE') { const e = new Error(); e.code = 'VEHICLE_UNAVAILABLE'; throw e; }
      const exists = await db.query('SELECT 1 FROM clients WHERE client_id=$1', [Number(clientId)]);
      if (!exists.rowCount) { const e = new Error(); e.code = '23503'; throw e; }
      const days = Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000);
      const ins = await db.query(`INSERT INTO rentals (client_id,vehicle_id,start_date,end_date,daily_rate,total_amount,status) VALUES ($1,$2,$3,$4,$5,$6,'ACTIVE') RETURNING rental_id`, [Number(clientId), Number(vehicleId), startDate, endDate, vehicle.rows[0].daily_rate, Number(vehicle.rows[0].daily_rate) * days]);
      await db.query("UPDATE vehicles SET status='RENTED' WHERE vehicle_id=$1", [Number(vehicleId)]);
      return ins.rows[0].rental_id;
    });
    const rental = await find(getPool(), rentalId);
    res.status(201).json({ data: rental, count: rental ? 1 : 0 });
  } catch (e) { fail(res, e, 'create rental'); }
});
router.post('/:id/return', async (req, res) => {
  const id = req.params.id, returnDate = req.body?.returnDate;
  if (!validId(id) || !iso(returnDate)) return res.status(400).json({ error: { message: 'Provide a valid rental ID and returnDate (YYYY-MM-DD).' } });
  try {
    await withTransaction(async (db) => {
      const locked = await db.query('SELECT rental_id,vehicle_id,start_date,status FROM rentals WHERE rental_id=$1 FOR UPDATE', [Number(id)]);
      if (!locked.rowCount) { const e = new Error(); e.code = 'RENTAL_MISSING'; throw e; }
      const rental = locked.rows[0];
      if (rental.status !== 'ACTIVE') { const e = new Error(); e.code = 'RENTAL_INACTIVE'; throw e; }
      if (returnDate < String(rental.start_date).slice(0, 10)) { const e = new Error(); e.code = '23514'; throw e; }
      await db.query("UPDATE rentals SET actual_return_date=$1,status='COMPLETED' WHERE rental_id=$2", [returnDate, Number(id)]);
      await db.query("UPDATE vehicles SET status='AVAILABLE' WHERE vehicle_id=$1", [rental.vehicle_id]);
    });
    const rental = await find(getPool(), Number(id));
    res.json({ data: rental, count: rental ? 1 : 0 });
  } catch (e) { if (e.code === '23514') return res.status(400).json({ error: { message: 'The supplied date is not valid for this rental.' } }); fail(res, e, 'return vehicle'); }
});
export default router;
