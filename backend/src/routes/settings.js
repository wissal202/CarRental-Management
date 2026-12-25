import { Router } from 'express';
import { getPool, withTransaction } from '../config/database.js';
const router = Router();
const fields = 'agency_name AS "AGENCY_NAME",email AS "EMAIL",phone AS "PHONE",city AS "CITY",address AS "ADDRESS",updated_at AS "UPDATED_AT"';
function validate(body = {}) {
  const v = Object.fromEntries(['agencyName', 'email', 'phone', 'city', 'address'].map((k) => [k, typeof body?.[k] === 'string' ? body[k].trim() : '']));
  if (!v.agencyName || v.agencyName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) || v.email.length > 254 || !v.phone || v.phone.length > 30 || !v.city || v.city.length > 100 || !v.address || v.address.length > 250) return null;
  return v;
}
const toAgency = (r) => r && ({ agencyName: r.AGENCY_NAME, email: r.EMAIL, phone: r.PHONE, city: r.CITY, address: r.ADDRESS, updatedAt: r.UPDATED_AT });
async function read(db) { const { rows } = await db.query(`SELECT ${fields} FROM agency_settings WHERE settings_id=1`); return toAgency(rows[0]); }
router.get('/agency', async (_req, res) => { try { const agency = await read(getPool()); res.json({ data: agency ?? { agencyName: '', email: '', phone: '', city: '', address: '', updatedAt: null }, count: agency ? 1 : 0 }); } catch (e) { console.error(`Failed to retrieve agency settings (${e?.code || 'UNKNOWN'}).`); res.status(500).json({ error: { message: 'Unable to access agency settings.' } }); } });
router.put('/agency', async (req, res) => {
  const agency = validate(req.body);
  if (!agency) return res.status(400).json({ error: { message: 'Provide a valid agency name, email, phone, city, and address within the allowed lengths.' } });
  try {
    const saved = await withTransaction(async (db) => {
      await db.query('INSERT INTO agency_settings (settings_id,agency_name,email,phone,city,address,updated_at) VALUES (1,$1,$2,$3,$4,$5,CURRENT_TIMESTAMP) ON CONFLICT (settings_id) DO UPDATE SET agency_name=EXCLUDED.agency_name,email=EXCLUDED.email,phone=EXCLUDED.phone,city=EXCLUDED.city,address=EXCLUDED.address,updated_at=CURRENT_TIMESTAMP', [agency.agencyName, agency.email, agency.phone, agency.city, agency.address]);
      return read(db);
    });
    res.json({ data: saved, count: 1, message: 'Agency settings saved.' });
  } catch (e) { console.error(`Failed to update agency settings (${e?.code || 'UNKNOWN'}).`); res.status(500).json({ error: { message: 'Unable to access agency settings.' } }); }
});
export default router;
