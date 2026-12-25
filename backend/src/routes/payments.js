import { Router } from 'express';
import { getPool, withTransaction } from '../config/database.js';
const router = Router();
const detail = `SELECT p.payment_id AS "PAYMENT_ID",p.rental_id AS "RENTAL_ID",p.amount AS "AMOUNT",p.payment_date AS "PAYMENT_DATE",p.method AS "METHOD",p.status AS "STATUS",p.reference AS "REFERENCE",r.client_id AS "CLIENT_ID",r.vehicle_id AS "VEHICLE_ID",r.start_date AS "START_DATE",r.end_date AS "END_DATE",r.actual_return_date AS "ACTUAL_RETURN_DATE",r.daily_rate AS "DAILY_RATE",r.total_amount AS "RENTAL_TOTAL_AMOUNT",r.status AS "RENTAL_STATUS",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME",c.phone AS "CLIENT_PHONE",c.email AS "CLIENT_EMAIL",v.brand AS "VEHICLE_BRAND",v.model AS "VEHICLE_MODEL",v.registration_number AS "VEHICLE_REGISTRATION_NUMBER" FROM payments p JOIN rentals r ON r.rental_id=p.rental_id JOIN clients c ON c.client_id=r.client_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id`;
const validId = (x) => Number.isSafeInteger(Number(x)) && Number(x) > 0;
async function find(id) { const { rows } = await getPool().query(`${detail} WHERE p.payment_id=$1`, [id]); return rows[0] ?? null; }
const fail = (res, e, action) => { console.error(`Failed to ${action} (${e?.code || 'UNKNOWN'}).`); const map = { RENTAL_MISSING: [404, 'The rental was not found.'], PAYMENT_AMOUNT: [400, 'Payment amount must be greater than zero.'], PAYMENT_METHOD: [400, 'Unsupported payment method.'], PAYMENT_OVER: [409, 'Payment amount exceeds the outstanding rental balance.'], '23503': [404, 'The rental was not found.'] }; const [status, message] = map[e.code] || [500, 'Unable to complete the payment operation.']; res.status(status).json({ error: { message } }); };
router.get('/', async (_req, res) => { try { const { rows } = await getPool().query(`${detail} ORDER BY p.payment_date DESC,p.payment_id DESC`); res.json({ data: rows, count: rows.length }); } catch (e) { fail(res, e, 'retrieve payments'); } });
router.get('/rentals/:rentalId/balance', async (req, res) => {
  if (!validId(req.params.rentalId)) return res.status(400).json({ error: { message: 'Provide a valid rental ID.' } });
  try {
    const { rows } = await getPool().query(`SELECT r.rental_id AS "RENTAL_ID",r.client_id AS "CLIENT_ID",r.vehicle_id AS "VEHICLE_ID",r.start_date AS "START_DATE",r.end_date AS "END_DATE",r.daily_rate AS "DAILY_RATE",r.total_amount AS "TOTAL_AMOUNT",r.status AS "RENTAL_STATUS",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME",v.brand AS "VEHICLE_BRAND",v.model AS "VEHICLE_MODEL",v.registration_number AS "VEHICLE_REGISTRATION_NUMBER",COALESCE(SUM(p.amount) FILTER (WHERE p.status='COMPLETED'),0) AS "PAID_AMOUNT",GREATEST(r.total_amount-COALESCE(SUM(p.amount) FILTER (WHERE p.status='COMPLETED'),0),0) AS "REMAINING_BALANCE" FROM rentals r JOIN clients c ON c.client_id=r.client_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id LEFT JOIN payments p ON p.rental_id=r.rental_id WHERE r.rental_id=$1 GROUP BY r.rental_id,c.client_id,v.vehicle_id`, [Number(req.params.rentalId)]);
    if (!rows.length) return res.status(404).json({ error: { message: 'The rental was not found.' } });
    res.json({ data: rows[0], count: 1 });
  } catch (e) { fail(res, e, 'retrieve rental payment balance'); }
});
router.get('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: { message: 'Provide a valid payment ID.' } });
  try { const payment = await find(Number(req.params.id)); if (!payment) return res.status(404).json({ error: { message: 'The payment was not found.' } }); res.json({ data: payment, count: 1 }); } catch (e) { fail(res, e, 'retrieve payment'); }
});
router.post('/', async (req, res) => {
  const { rentalId, amount, method, reference } = req.body ?? {}, numericAmount = Number(amount);
  const methods = new Set(['CASH', 'CARD', 'BANK_TRANSFER', 'OTHER']);
  if (!validId(rentalId) || amount === undefined || amount === null || amount === '' || !Number.isFinite(numericAmount) || numericAmount <= 0 || typeof method !== 'string' || !methods.has(method) || (reference != null && typeof reference !== 'string') || (typeof reference === 'string' && reference.length > 100)) return res.status(400).json({ error: { message: 'Provide a valid rentalId, a positive amount, an allowed method, and an optional reference of at most 100 characters.' } });
  try {
    const paymentId = await withTransaction(async (db) => {
      const rental = await db.query('SELECT rental_id,total_amount FROM rentals WHERE rental_id=$1 FOR UPDATE', [Number(rentalId)]);
      if (!rental.rowCount) { const e = new Error(); e.code = 'RENTAL_MISSING'; throw e; }
      const paid = await db.query("SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE rental_id=$1 AND status='COMPLETED'", [Number(rentalId)]);
      if (numericAmount > Number(rental.rows[0].total_amount) - Number(paid.rows[0].total)) { const e = new Error(); e.code = 'PAYMENT_OVER'; throw e; }
      const inserted = await db.query("INSERT INTO payments (rental_id,amount,method,status,reference) VALUES ($1,$2,$3,'COMPLETED',$4) RETURNING payment_id", [Number(rentalId), numericAmount, method, reference ?? null]);
      return inserted.rows[0].payment_id;
    });
    const payment = await find(paymentId);
    if (!payment) return res.status(500).json({ error: { message: 'The payment was recorded, but its details could not be retrieved.' } });
    res.status(201).json({ data: payment, count: 1 });
  } catch (e) { fail(res, e, 'record payment'); }
});
export default router;
