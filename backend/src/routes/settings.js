import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

function validateAgency(body = {}) {
  body ??= {};
  const values = {
    agencyName: typeof body.agencyName === 'string' ? body.agencyName.trim() : '',
    email: typeof body.email === 'string' ? body.email.trim() : '',
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    city: typeof body.city === 'string' ? body.city.trim() : '',
    address: typeof body.address === 'string' ? body.address.trim() : '',
  };
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!values.agencyName || values.agencyName.length > 120
    || !emailPattern.test(values.email) || values.email.length > 254
    || !values.phone || values.phone.length > 30
    || !values.city || values.city.length > 100
    || !values.address || values.address.length > 250) return null;
  return values;
}

function agencyFromRow(row) {
  if (!row) return null;
  return {
    agencyName: row.AGENCY_NAME,
    email: row.EMAIL,
    phone: row.PHONE,
    city: row.CITY,
    address: row.ADDRESS,
    updatedAt: row.UPDATED_AT,
  };
}

function respondWithDatabaseError(response, error, action) {
  const code = safeErrorCode(error);
  console.error(`Failed to ${action} agency settings (${code}).`);
  if (code === 'ORA-00942' || code === 'ORA-01031') {
    return response.status(503).json({ error: { message: 'Agency settings are not available yet. Ask the database owner to run database/07_create_agency_settings.sql and verify its grants.' } });
  }
  response.status(500).json({ error: { message: 'Unable to access agency settings.' } });
}

async function readAgency(connection) {
  const result = await connection.execute(
    `SELECT AGENCY_NAME, EMAIL, PHONE, CITY, ADDRESS, UPDATED_AT
       FROM CARRENTAL_OWNER.AGENCY_SETTINGS
      WHERE SETTINGS_ID = 1`,
    [],
    { outFormat: oracledb.OUT_FORMAT_OBJECT },
  );
  return agencyFromRow(result.rows?.[0]);
}

router.get('/agency', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const agency = await readAgency(connection);
    if (!agency) {
      return response.status(503).json({ error: { message: 'Agency settings are not initialized. Ask the database owner to run database/07_create_agency_settings.sql.' } });
    }
    response.json({ data: agency, count: 1 });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve');
  } finally {
    if (connection) {
      try { await connection.close() } catch (error) { console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`) }
    }
  }
});

router.put('/agency', async (request, response) => {
  const agency = validateAgency(request.body);
  if (!agency) {
    return response.status(400).json({ error: { message: 'Provide a valid agency name, email, phone, city, and address within the allowed lengths.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `UPDATE CARRENTAL_OWNER.AGENCY_SETTINGS
          SET AGENCY_NAME = :agencyName,
              EMAIL = :email,
              PHONE = :phone,
              CITY = :city,
              ADDRESS = :address,
              UPDATED_AT = SYSTIMESTAMP
        WHERE SETTINGS_ID = 1`,
      agency,
    );
    if (!result.rowsAffected) {
      return response.status(503).json({ error: { message: 'Agency settings are not initialized. Ask the database owner to run database/07_create_agency_settings.sql.' } });
    }
    await connection.commit();
    const savedAgency = await readAgency(connection);
    response.json({ data: savedAgency, count: savedAgency ? 1 : 0, message: 'Agency settings saved.' });
  } catch (error) {
    if (connection) {
      try { await connection.rollback() } catch (rollbackError) { console.error(`Agency settings rollback failed (${safeErrorCode(rollbackError)}).`) }
    }
    respondWithDatabaseError(response, error, 'update');
  } finally {
    if (connection) {
      try { await connection.close() } catch (error) { console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`) }
    }
  }
});

export default router;
