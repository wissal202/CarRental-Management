import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

const PAYMENT_DETAILS_SQL = `
  SELECT p.PAYMENT_ID AS PAYMENT_ID,
         p.RENTAL_ID AS RENTAL_ID,
         p.AMOUNT AS AMOUNT,
         p.PAYMENT_DATE AS PAYMENT_DATE,
         p.METHOD AS METHOD,
         p.STATUS AS STATUS,
         p.REFERENCE AS REFERENCE,
         r.CLIENT_ID AS CLIENT_ID,
         r.VEHICLE_ID AS VEHICLE_ID,
         r.START_DATE AS START_DATE,
         r.END_DATE AS END_DATE,
         r.ACTUAL_RETURN_DATE AS ACTUAL_RETURN_DATE,
         r.DAILY_RATE AS DAILY_RATE,
         r.TOTAL_AMOUNT AS RENTAL_TOTAL_AMOUNT,
         r.STATUS AS RENTAL_STATUS,
         c.FIRST_NAME AS CLIENT_FIRST_NAME,
         c.LAST_NAME AS CLIENT_LAST_NAME,
         c.PHONE AS CLIENT_PHONE,
         c.EMAIL AS CLIENT_EMAIL,
         v.BRAND AS VEHICLE_BRAND,
         v.MODEL AS VEHICLE_MODEL,
         v.REGISTRATION_NUMBER AS VEHICLE_REGISTRATION_NUMBER
    FROM CARRENTAL_OWNER.PAYMENTS p
    JOIN CARRENTAL_OWNER.RENTALS r ON r.RENTAL_ID = p.RENTAL_ID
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

function respondWithDatabaseError(response, error, action) {
  const code = safeErrorCode(error);
  console.error(`Failed to ${action} (${code}).`);

  const knownErrors = {
    'ORA-20010': [404, 'The rental was not found.'],
    'ORA-20011': [400, 'Payment amount must be greater than zero.'],
    'ORA-20012': [400, 'Unsupported payment method.'],
    'ORA-20013': [409, 'Payment amount exceeds the outstanding rental balance.'],
    'ORA-02291': [404, 'The rental was not found.'],
  };
  const [status, message] = knownErrors[code] ?? [500, 'Unable to complete the payment operation.'];
  response.status(status).json({ error: { message } });
}

async function findPayment(connection, paymentId) {
  const result = await connection.execute(
    `${PAYMENT_DETAILS_SQL}\n   WHERE p.PAYMENT_ID = :paymentId`,
    { paymentId },
    { outFormat: oracledb.OUT_FORMAT_OBJECT },
  );
  return result.rows?.[0] ?? null;
}

router.get('/', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `${PAYMENT_DETAILS_SQL}\n   ORDER BY p.PAYMENT_DATE DESC, p.PAYMENT_ID DESC`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    const payments = result.rows ?? [];
    response.json({ data: payments, count: payments.length });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve payments');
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

router.get('/rentals/:rentalId/balance', async (request, response) => {
  const rentalId = request.params.rentalId;
  if (!isPositiveInteger(rentalId)) {
    return response.status(400).json({ error: { message: 'Provide a valid rental ID.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const rentalResult = await connection.execute(
      `SELECT r.RENTAL_ID AS RENTAL_ID,
              r.CLIENT_ID AS CLIENT_ID,
              r.VEHICLE_ID AS VEHICLE_ID,
              r.START_DATE AS START_DATE,
              r.END_DATE AS END_DATE,
              r.DAILY_RATE AS DAILY_RATE,
              r.TOTAL_AMOUNT AS TOTAL_AMOUNT,
              r.STATUS AS RENTAL_STATUS,
              c.FIRST_NAME AS CLIENT_FIRST_NAME,
              c.LAST_NAME AS CLIENT_LAST_NAME,
              v.BRAND AS VEHICLE_BRAND,
              v.MODEL AS VEHICLE_MODEL,
              v.REGISTRATION_NUMBER AS VEHICLE_REGISTRATION_NUMBER
         FROM CARRENTAL_OWNER.RENTALS r
         JOIN CARRENTAL_OWNER.CLIENTS c ON c.CLIENT_ID = r.CLIENT_ID
         JOIN CARRENTAL_OWNER.VEHICLES v ON v.VEHICLE_ID = r.VEHICLE_ID
        WHERE r.RENTAL_ID = :rentalId`,
      { rentalId: Number(rentalId) },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    const rental = rentalResult.rows?.[0];
    if (!rental) {
      return response.status(404).json({ error: { message: 'The rental was not found.' } });
    }

    const balanceResult = await connection.execute(
      `BEGIN
         :remainingBalance := CARRENTAL_OWNER.PAYMENT_PKG.balance_due(:rentalId);
       END;`,
      {
        rentalId: Number(rentalId),
        remainingBalance: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
    );
    const balanceOut = balanceResult.outBinds?.remainingBalance;
    const remainingBalance = Array.isArray(balanceOut) ? balanceOut[0] : balanceOut;
    response.json({
      data: {
        ...rental,
        PAID_AMOUNT: Number(rental.TOTAL_AMOUNT) - Number(remainingBalance),
        REMAINING_BALANCE: remainingBalance,
      },
      count: 1,
    });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve rental payment balance');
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
  const paymentId = request.params.id;
  if (!isPositiveInteger(paymentId)) {
    return response.status(400).json({ error: { message: 'Provide a valid payment ID.' } });
  }

  let connection;
  try {
    connection = await getConnection();
    const payment = await findPayment(connection, Number(paymentId));
    if (!payment) {
      return response.status(404).json({ error: { message: 'The payment was not found.' } });
    }
    response.json({ data: payment, count: 1 });
  } catch (error) {
    respondWithDatabaseError(response, error, 'retrieve payment');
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
  const { rentalId, amount, method, reference } = body;
  const numericAmount = Number(amount);
  const allowedMethods = new Set(['CASH', 'CARD', 'BANK_TRANSFER', 'OTHER']);
  if (!isPositiveInteger(rentalId)
    || amount === undefined || amount === null || amount === ''
    || !Number.isFinite(numericAmount) || numericAmount <= 0
    || typeof method !== 'string' || !allowedMethods.has(method)
    || (reference !== undefined && reference !== null && typeof reference !== 'string')
    || (typeof reference === 'string' && reference.length > 100)) {
    return response.status(400).json({
      error: { message: 'Provide a valid rentalId, a positive amount, an allowed method, and an optional reference of at most 100 characters.' },
    });
  }

  let connection;
  try {
    connection = await getConnection();
    const result = await connection.execute(
      `BEGIN
         CARRENTAL_OWNER.PAYMENT_PKG.record_payment(
           p_rental_id => :rentalId,
           p_amount => :amount,
           p_method => :method,
           p_reference => :reference,
           p_payment_id => :paymentId
         );
       END;`,
      {
        rentalId: Number(rentalId),
        amount: numericAmount,
        method,
        reference: reference ?? null,
        paymentId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      },
    );

    await connection.commit();
    const outputId = result.outBinds?.paymentId;
    const paymentId = Array.isArray(outputId) ? outputId[0] : outputId;
    const payment = await findPayment(connection, paymentId);
    if (!payment) {
      return response.status(500).json({ error: { message: 'The payment was recorded, but its details could not be retrieved.' } });
    }
    response.status(201).json({ data: payment, count: 1 });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(`Payment creation rollback failed (${safeErrorCode(rollbackError)}).`);
      }
    }
    respondWithDatabaseError(response, error, 'record payment');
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
