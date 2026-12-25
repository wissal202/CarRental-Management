import { Router } from 'express';
import { getPool } from '../config/database.js';

const router = Router();
const fields = 'client_id AS "CLIENT_ID", first_name AS "FIRST_NAME", last_name AS "LAST_NAME", email AS "EMAIL", phone AS "PHONE", license_number AS "LICENSE_NUMBER", created_at AS "CREATED_AT"';
const validId = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0;
function validate(body = {}) {
  const value = Object.fromEntries(['firstName', 'lastName', 'email', 'phone', 'licenseNumber'].map((key) => [key, typeof body?.[key] === 'string' ? body[key].trim() : '']));
  if (!value.firstName || value.firstName.length > 80 || !value.lastName || value.lastName.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) || value.email.length > 254 || !value.phone || value.phone.length > 30 || !value.licenseNumber || value.licenseNumber.length > 50) return null;
  return value;
}
const errorCode = (error) => error?.code || 'UNKNOWN';
function mutationError(res, error, action) {
  console.error(`Failed to ${action} client (${errorCode(error)}).`);
  if (error.code === '23505') return res.status(409).json({ error: { message: 'A client with this email address or driving licence number already exists.' } });
  if (error.code === '23503') return res.status(409).json({ error: { message: 'This client cannot be deleted because rentals or other records are linked to them.' } });
  return res.status(500).json({ error: { message: `Unable to ${action} client.` } });
}

router.get('/', async (_req, res) => {
  try {
    const { rows } = await getPool().query(`SELECT ${fields} FROM clients ORDER BY client_id`);
    res.json({ data: rows, count: rows.length });
  } catch (error) { console.error(`Failed to retrieve clients (${errorCode(error)}).`); res.status(500).json({ error: { message: 'Unable to retrieve clients.' } }); }
});

router.post('/', async (req, res) => {
  const client = validate(req.body);
  if (!client) return res.status(400).json({ error: { message: 'Provide valid first name, last name, email, phone, and driving licence number.' } });
  try {
    const { rows } = await getPool().query(`INSERT INTO clients (first_name,last_name,email,phone,license_number) VALUES ($1,$2,$3,$4,$5) RETURNING ${fields}`, [client.firstName, client.lastName, client.email, client.phone, client.licenseNumber]);
    res.status(201).json({ data: rows[0], count: 1 });
  } catch (error) { mutationError(res, error, 'create'); }
});

router.put('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: { message: 'Provide a valid client ID.' } });
  const client = validate(req.body);
  if (!client) return res.status(400).json({ error: { message: 'Provide valid first name, last name, email, phone, and driving licence number.' } });
  try {
    const { rows } = await getPool().query(`UPDATE clients SET first_name=$1,last_name=$2,email=$3,phone=$4,license_number=$5 WHERE client_id=$6 RETURNING ${fields}`, [client.firstName, client.lastName, client.email, client.phone, client.licenseNumber, Number(req.params.id)]);
    if (!rows.length) return res.status(404).json({ error: { message: 'The client was not found.' } });
    res.json({ data: rows[0], count: 1 });
  } catch (error) { mutationError(res, error, 'update'); }
});

router.delete('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: { message: 'Provide a valid client ID.' } });
  try {
    const { rowCount } = await getPool().query('DELETE FROM clients WHERE client_id=$1', [Number(req.params.id)]);
    if (!rowCount) return res.status(404).json({ error: { message: 'The client was not found.' } });
    res.json({ data: { clientId: Number(req.params.id), deleted: true }, count: 1 });
  } catch (error) { mutationError(res, error, 'delete'); }
});

export default router;
