import { Router } from 'express';
import { getPool, withTransaction } from '../config/database.js';
const router = Router();
const detail = `SELECT ct.contract_id AS "CONTRACT_ID",ct.rental_id AS "RENTAL_ID",ct.contract_number AS "CONTRACT_NUMBER",ct.signed_at AS "SIGNED_AT",ct.terms_text AS "TERMS_TEXT",ct.status AS "STATUS",ct.created_at AS "CREATED_AT",r.client_id AS "CLIENT_ID",r.vehicle_id AS "VEHICLE_ID",r.start_date AS "START_DATE",r.end_date AS "END_DATE",r.actual_return_date AS "ACTUAL_RETURN_DATE",r.daily_rate AS "DAILY_RATE",r.total_amount AS "TOTAL_AMOUNT",r.status AS "RENTAL_STATUS",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME",c.phone AS "CLIENT_PHONE",c.email AS "CLIENT_EMAIL",v.brand AS "VEHICLE_BRAND",v.model AS "VEHICLE_MODEL",v.registration_number AS "VEHICLE_REGISTRATION_NUMBER" FROM contracts ct JOIN rentals r ON r.rental_id=ct.rental_id JOIN clients c ON c.client_id=r.client_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id`;
const validId = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0;
async function find(id) { const { rows } = await getPool().query(`${detail} WHERE ct.contract_id=$1`, [id]); return rows[0] ?? null; }
function fail(res, e, action) { console.error(`Failed to ${action} (${e?.code || 'UNKNOWN'}).`); if (e.code === '23505') return res.status(409).json({ error: { message: 'A contract already exists for this rental or contract number.' } }); if (e.code === '23503') return res.status(404).json({ error: { message: 'The rental was not found.' } }); return res.status(500).json({ error: { message: 'Unable to complete the contract operation.' } }); }
router.get('/', async (_req, res) => { try { const { rows } = await getPool().query(`${detail} ORDER BY ct.created_at DESC,ct.contract_id DESC`); res.json({ data: rows, count: rows.length }); } catch (e) { fail(res, e, 'retrieve contracts'); } });
router.get('/:id', async (req, res) => { if (!validId(req.params.id)) return res.status(400).json({ error: { message: 'Provide a valid contract ID.' } }); try { const contract = await find(Number(req.params.id)); if (!contract) return res.status(404).json({ error: { message: 'The contract was not found.' } }); res.json({ data: contract, count: 1 }); } catch (e) { fail(res, e, 'retrieve contract'); } });
router.post('/', async (req, res) => {
  const { rentalId, contractNumber, termsText } = req.body ?? {};
  if (!validId(rentalId) || typeof contractNumber !== 'string' || !contractNumber.trim() || contractNumber.trim().length > 40 || (termsText != null && typeof termsText !== 'string') || (typeof termsText === 'string' && termsText.length > 2000)) return res.status(400).json({ error: { message: 'Provide a valid rentalId, a contractNumber of at most 40 characters, and termsText of at most 2000 characters.' } });
  try {
    const id = await withTransaction(async (db) => {
      const rental = await db.query('SELECT rental_id FROM rentals WHERE rental_id=$1 FOR UPDATE', [Number(rentalId)]);
      if (!rental.rowCount) { const e = new Error(); e.code = '23503'; throw e; }
      const { rows } = await db.query("INSERT INTO contracts (rental_id,contract_number,terms_text,status) VALUES ($1,$2,$3,'DRAFT') RETURNING contract_id", [Number(rentalId), contractNumber.trim(), termsText ?? null]);
      return rows[0].contract_id;
    });
    const contract = await find(id);
    if (!contract) return res.status(500).json({ error: { message: 'The contract was created, but its details could not be retrieved.' } });
    res.status(201).json({ data: contract, count: 1 });
  } catch (e) { fail(res, e, 'create contract'); }
});
export default router;
