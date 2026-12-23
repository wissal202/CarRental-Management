import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

const CLIENT_SELECT = `SELECT CLIENT_ID, FIRST_NAME, LAST_NAME, EMAIL, PHONE, LICENSE_NUMBER, CREATED_AT
                         FROM CARRENTAL_OWNER.CLIENTS`;

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

function validateClient(body = {}) {
  body ??= {};
  const client = {
    firstName: typeof body.firstName === 'string' ? body.firstName.trim() : '',
    lastName: typeof body.lastName === 'string' ? body.lastName.trim() : '',
    email: typeof body.email === 'string' ? body.email.trim() : '',
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    licenseNumber: typeof body.licenseNumber === 'string' ? body.licenseNumber.trim() : '',
  };
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!client.firstName || client.firstName.length > 80
    || !client.lastName || client.lastName.length > 80
    || !client.email || client.email.length > 254 || !emailPattern.test(client.email)
    || !client.phone || client.phone.length > 30
    || !client.licenseNumber || client.licenseNumber.length > 50) {
    return null;
  }
  return client;
}

function isPositiveInteger(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function respondWithMutationError(response, error, action) {
  const code = safeErrorCode(error);
  console.error(`Failed to ${action} (${code}).`);
  if (code === 'ORA-00001') {
    return response.status(409).json({ error: { message: 'A client with this email address or driving licence number already exists.' } });
  }
  if (code === 'ORA-02292') {
    return response.status(409).json({ error: { message: 'This client cannot be deleted because rentals or other records are linked to them.' } });
  }
  response.status(500).json({ error: { message: `Unable to ${action} client.` } });
}

async function findClient(connection, clientId) {
  const result = await connection.execute(
    `${CLIENT_SELECT}\n                        WHERE CLIENT_ID = :clientId`,
    { clientId },
    { outFormat: oracledb.OUT_FORMAT_OBJECT },
  );
  return result.rows?.[0] ?? null;
}

router.get('/', async (_request, response) => {
  let connection;

  try {
    connection = await getConnection();
    const result = await connection.execute(
      `SELECT CLIENT_ID, FIRST_NAME, LAST_NAME, EMAIL, PHONE, LICENSE_NUMBER, CREATED_AT
       FROM CARRENTAL_OWNER.CLIENTS
       ORDER BY CLIENT_ID`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    const clients = result.rows ?? [];
    response.json({ data: clients, count: clients.length });
  } catch (error) {
    console.error(`Failed to retrieve clients (${safeErrorCode(error)}).`);
    response.status(500).json({
      error: {
        message: 'Unable to retrieve clients.',
      },
    });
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

router.post('/', async (request, response) => {
  const client = validateClient(request.body);
  if (!client) {
    return response.status(400).json({ error: { message: 'Provide valid first name, last name, email, phone, and driving licence number.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `INSERT INTO CARRENTAL_OWNER.CLIENTS (FIRST_NAME, LAST_NAME, EMAIL, PHONE, LICENSE_NUMBER)
       VALUES (:firstName, :lastName, :email, :phone, :licenseNumber)
       RETURNING CLIENT_ID INTO :clientId`,
      {
        ...client,
        clientId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
    );
    const outputId = result.outBinds?.clientId;
    const clientId = Array.isArray(outputId) ? outputId[0] : outputId;
    await connection.commit();
    const savedClient = await findClient(connection, clientId);
    response.status(201).json({ data: savedClient, count: savedClient ? 1 : 0 });
  } catch (error) {
    if (connection) {
      try { await connection.rollback() } catch (rollbackError) { console.error(`Client creation rollback failed (${safeErrorCode(rollbackError)}).`) }
    }
    respondWithMutationError(response, error, 'create');
  } finally {
    if (connection) {
      try { await connection.close() } catch (error) { console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`) }
    }
  }
});

router.put('/:id', async (request, response) => {
  const clientId = request.params.id;
  const client = validateClient(request.body);
  if (!isPositiveInteger(clientId)) {
    return response.status(400).json({ error: { message: 'Provide a valid client ID.' } });
  }
  if (!client) {
    return response.status(400).json({ error: { message: 'Provide valid first name, last name, email, phone, and driving licence number.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `UPDATE CARRENTAL_OWNER.CLIENTS
          SET FIRST_NAME = :firstName,
              LAST_NAME = :lastName,
              EMAIL = :email,
              PHONE = :phone,
              LICENSE_NUMBER = :licenseNumber
        WHERE CLIENT_ID = :clientId`,
      { ...client, clientId: Number(clientId) },
    );
    if (!result.rowsAffected) {
      return response.status(404).json({ error: { message: 'The client was not found.' } });
    }
    await connection.commit();
    const savedClient = await findClient(connection, Number(clientId));
    response.json({ data: savedClient, count: savedClient ? 1 : 0 });
  } catch (error) {
    if (connection) {
      try { await connection.rollback() } catch (rollbackError) { console.error(`Client update rollback failed (${safeErrorCode(rollbackError)}).`) }
    }
    respondWithMutationError(response, error, 'update');
  } finally {
    if (connection) {
      try { await connection.close() } catch (error) { console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`) }
    }
  }
});

router.delete('/:id', async (request, response) => {
  const clientId = request.params.id;
  if (!isPositiveInteger(clientId)) {
    return response.status(400).json({ error: { message: 'Provide a valid client ID.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `DELETE FROM CARRENTAL_OWNER.CLIENTS WHERE CLIENT_ID = :clientId`,
      { clientId: Number(clientId) },
    );
    if (!result.rowsAffected) {
      return response.status(404).json({ error: { message: 'The client was not found.' } });
    }
    await connection.commit();
    response.json({ data: { clientId: Number(clientId), deleted: true }, count: 1 });
  } catch (error) {
    if (connection) {
      try { await connection.rollback() } catch (rollbackError) { console.error(`Client deletion rollback failed (${safeErrorCode(rollbackError)}).`) }
    }
    respondWithMutationError(response, error, 'delete');
  } finally {
    if (connection) {
      try { await connection.close() } catch (error) { console.error(`Failed to release Oracle connection (${safeErrorCode(error)}).`) }
    }
  }
});

export default router;
