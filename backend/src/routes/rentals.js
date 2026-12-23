import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

const RENTAL_DETAILS_SQL = `
  SELECT r.RENTAL_ID AS RENTAL_ID,
         r.CLIENT_ID AS CLIENT_ID,
         r.VEHICLE_ID AS VEHICLE_ID,
         r.START_DATE AS START_DATE,
         r.END_DATE AS END_DATE,
         r.ACTUAL_RETURN_DATE AS ACTUAL_RETURN_DATE,
         r.DAILY_RATE AS DAILY_RATE,
         r.TOTAL_AMOUNT AS TOTAL_AMOUNT,
         r.STATUS AS STATUS,
         r.CREATED_AT AS CREATED_AT,
         c.FIRST_NAME AS CLIENT_FIRST_NAME,
         c.LAST_NAME AS CLIENT_LAST_NAME,
         v.BRAND AS VEHICLE_BRAND,
         v.MODEL AS VEHICLE_MODEL,
         v.REGISTRATION_NUMBER AS VEHICLE_REGISTRATION_NUMBER
    FROM CARRENTAL_OWNER.RENTALS r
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

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

async function findRental(connection, rentalId) {
  const result = await connection.execute(
    `${RENTAL_DETAILS_SQL}\n   WHERE r.RENTAL_ID = :rentalId`,
    { rentalId },
    { outFormat: oracledb.OUT_FORMAT_OBJECT },
  );
  return result.rows?.[0] ?? null;
}

function respondWithDatabaseError(response, error, action) {
  const code = safeErrorCode(error);
  console.error(`Failed to ${action} (${code}).`);

  const knownErrors = {
    'ORA-20001': [400, 'End date must be after start date.'],
    'ORA-20003': [409, 'The selected vehicle is not available.'],
    'ORA-20004': [404, 'The selected vehicle was not found.'],
    'ORA-20005': [409, 'Only an active rental can be returned.'],
    'ORA-20006': [404, 'The rental was not found.'],
    'ORA-02290': [400, 'The supplied date is not valid for this rental.'],
    'ORA-02291': [400, 'The selected client or vehicle was not found.'],
  };
  const [status, message] = knownErrors[code] ?? [500, 'Unable to complete the rental operation.'];
  response.status(status).json({ error: { message } });
}

router.get('/', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `${RENTAL_DETAILS_SQL}\n   ORDER BY r.CREATED_AT DESC, r.RENTAL_ID DESC`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    const rentals = result.rows ?? [];
    response.json({ data: rentals, count: rentals.length });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve rentals');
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
  const { clientId, vehicleId, startDate, endDate } = body;
  if (!isPositiveInteger(clientId) || !isPositiveInteger(vehicleId)
    || !isIsoDate(startDate) || !isIsoDate(endDate) || endDate <= startDate) {
    return response.status(400).json({
      error: { message: 'Provide valid client and vehicle IDs, and an end date after the start date (YYYY-MM-DD).' },
    });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `BEGIN
         CARRENTAL_OWNER.RENTAL_PKG.create_rental(
           p_client_id => :clientId,
           p_vehicle_id => :vehicleId,
           p_start_date => TO_DATE(:startDate, 'YYYY-MM-DD'),
           p_end_date => TO_DATE(:endDate, 'YYYY-MM-DD'),
           p_rental_id => :rentalId
         );
       END;`,
      {
        clientId: Number(clientId),
        vehicleId: Number(vehicleId),
        startDate,
        endDate,
        rentalId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
    );

    await connection.commit();
    const outputId = result.outBinds?.rentalId;
    const rentalId = Array.isArray(outputId) ? outputId[0] : outputId;
    const rental = await findRental(connection, rentalId);
    if (!rental) {
      return response.status(500).json({ error: { message: 'The rental was created, but its details could not be retrieved.' } });
    }
    response.status(201).json({ data: rental, count: 1 });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(`Rental creation rollback failed (${safeErrorCode(rollbackError)}).`);
      }
    }
    respondWithDatabaseError(response, error, 'create rental');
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

router.post('/:id/return', async (request, response) => {
  const rentalId = request.params.id;
  const returnDate = request.body?.returnDate;
  if (!isPositiveInteger(rentalId) || !isIsoDate(returnDate)) {
    return response.status(400).json({ error: { message: 'Provide a valid rental ID and returnDate (YYYY-MM-DD).' } });
  }

  let connection;
  try {
    connection = await getConnection();
    await connection.execute(
      `BEGIN
         CARRENTAL_OWNER.RENTAL_PKG.return_vehicle(
           p_rental_id => :rentalId,
           p_return_date => TO_DATE(:returnDate, 'YYYY-MM-DD')
         );
       END;`,
      { rentalId: Number(rentalId), returnDate },
    );

    await connection.commit();
    const rental = await findRental(connection, Number(rentalId));
    if (!rental) {
      return response.status(404).json({ error: { message: 'The rental was not found.' } });
    }
    response.json({ data: rental, count: 1 });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(`Rental return rollback failed (${safeErrorCode(rollbackError)}).`);
      }
    }
    respondWithDatabaseError(response, error, 'return vehicle');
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
