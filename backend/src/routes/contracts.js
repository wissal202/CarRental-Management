import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

const CONTRACT_DETAILS_SQL = `
  SELECT ct.CONTRACT_ID AS CONTRACT_ID,
         ct.RENTAL_ID AS RENTAL_ID,
         ct.CONTRACT_NUMBER AS CONTRACT_NUMBER,
         ct.SIGNED_AT AS SIGNED_AT,
         ct.TERMS_TEXT AS TERMS_TEXT,
         ct.STATUS AS STATUS,
         ct.CREATED_AT AS CREATED_AT,
         r.CLIENT_ID AS CLIENT_ID,
         r.VEHICLE_ID AS VEHICLE_ID,
         r.START_DATE AS START_DATE,
         r.END_DATE AS END_DATE,
         r.ACTUAL_RETURN_DATE AS ACTUAL_RETURN_DATE,
         r.DAILY_RATE AS DAILY_RATE,
         r.TOTAL_AMOUNT AS TOTAL_AMOUNT,
         r.STATUS AS RENTAL_STATUS,
         c.FIRST_NAME AS CLIENT_FIRST_NAME,
         c.LAST_NAME AS CLIENT_LAST_NAME,
         c.PHONE AS CLIENT_PHONE,
         c.EMAIL AS CLIENT_EMAIL,
         v.BRAND AS VEHICLE_BRAND,
         v.MODEL AS VEHICLE_MODEL,
         v.REGISTRATION_NUMBER AS VEHICLE_REGISTRATION_NUMBER
    FROM CARRENTAL_OWNER.CONTRACTS ct
    JOIN CARRENTAL_OWNER.RENTALS r ON r.RENTAL_ID = ct.RENTAL_ID
    JOIN CARRENTAL_OWNER.CLIENTS c ON c.CLIENT_ID = r.CLIENT_ID
    JOIN CARRENTAL_OWNER.VEHICLES v ON v.VEHICLE_ID = r.VEHICLE_ID`;

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

function isPositiveInteger(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

async function findContract(connection, contractId) {
  const result = await connection.execute(
    `${CONTRACT_DETAILS_SQL}\n   WHERE ct.CONTRACT_ID = :contractId`,
    { contractId },
    { outFormat: oracledb.OUT_FORMAT_OBJECT },
  );
  return result.rows?.[0] ?? null;
}

function respondWithDatabaseError(response, error, action) {
  const code = safeErrorCode(error);
  console.error(`Failed to ${action} (${code}).`);

  const knownErrors = {
    'ORA-20007': [409, 'A contract already exists for this rental or contract number.'],
    'ORA-20008': [404, 'The rental was not found.'],
    'ORA-02291': [404, 'The rental was not found.'],
    'ORA-00001': [409, 'A contract already exists for this rental or contract number.'],
  };
  const [status, message] = knownErrors[code] ?? [500, 'Unable to complete the contract operation.'];
  response.status(status).json({ error: { message } });
}

router.get('/', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `${CONTRACT_DETAILS_SQL}\n   ORDER BY ct.CREATED_AT DESC, ct.CONTRACT_ID DESC`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    const contracts = result.rows ?? [];
    response.json({ data: contracts, count: contracts.length });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve contracts');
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

router.get('/:id', async (request, response) => {
  const contractId = request.params.id;
  if (!isPositiveInteger(contractId)) {
    return response.status(400).json({ error: { message: 'Provide a valid contract ID.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const contract = await findContract(connection, Number(contractId));
    if (!contract) {
      return response.status(404).json({ error: { message: 'The contract was not found.' } });
    }
    response.json({ data: contract, count: 1 });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve contract');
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
  const body = request.body ?? {};
  const { rentalId, contractNumber, termsText } = body;
  if (!isPositiveInteger(rentalId)
    || typeof contractNumber !== 'string'
    || !contractNumber.trim()
    || contractNumber.trim().length > 40
    || (termsText !== undefined && termsText !== null && typeof termsText !== 'string')
    || (typeof termsText === 'string' && termsText.length > 2000)) {
    return response.status(400).json({
      error: { message: 'Provide a valid rentalId, a contractNumber of at most 40 characters, and termsText of at most 2000 characters.' },
    });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `BEGIN
         CARRENTAL_OWNER.RENTAL_PKG.create_contract(
           p_rental_id => :rentalId,
           p_contract_number => :contractNumber,
           p_terms_text => :termsText,
           p_contract_id => :contractId
         );
       END;`,
      {
        rentalId: Number(rentalId),
        contractNumber: contractNumber.trim(),
        termsText: termsText ?? null,
        contractId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
    );

    await connection.commit();
    const outputId = result.outBinds?.contractId;
    const contractId = Array.isArray(outputId) ? outputId[0] : outputId;
    const contract = await findContract(connection, contractId);
    if (!contract) {
      return response.status(500).json({ error: { message: 'The contract was created, but its details could not be retrieved.' } });
    }
    response.status(201).json({ data: contract, count: 1 });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(`Contract creation rollback failed (${safeErrorCode(rollbackError)}).`);
      }
    }
    respondWithDatabaseError(response, error, 'create contract');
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
