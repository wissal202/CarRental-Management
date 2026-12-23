import { Router } from 'express';
import oracledb from 'oracledb';
import { getConnection } from '../config/database.js';

const router = Router();

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

router.get('/', async (_request, response) => {
  let connection;
  try {
    connection = await getConnection();
    const queryOptions = { outFormat: oracledb.OUT_FORMAT_OBJECT };

    const fleetResult = await connection.execute(
      `SELECT COUNT(*) AS TOTAL,
              SUM(CASE WHEN STATUS = 'AVAILABLE' THEN 1 ELSE 0 END) AS AVAILABLE,
              SUM(CASE WHEN STATUS = 'RENTED' THEN 1 ELSE 0 END) AS RENTED,
              SUM(CASE WHEN STATUS = 'MAINTENANCE' THEN 1 ELSE 0 END) AS MAINTENANCE
         FROM CARRENTAL_OWNER.VEHICLES`,
      [], queryOptions,
    );
    const rentalResult = await connection.execute(
      `SELECT COUNT(*) AS TOTAL,
              SUM(CASE WHEN STATUS = 'ACTIVE' THEN 1 ELSE 0 END) AS ACTIVE,
              SUM(CASE WHEN STATUS = 'COMPLETED' THEN 1 ELSE 0 END) AS COMPLETED
         FROM CARRENTAL_OWNER.RENTALS`,
      [], queryOptions,
    );
    const rentalStatusesResult = await connection.execute(
      `SELECT status AS STATUS, COUNT(*) AS COUNT
         FROM CARRENTAL_OWNER.RENTALS
        GROUP BY status
        ORDER BY status`,
      [], queryOptions,
    );
    const clientResult = await connection.execute(
      `SELECT COUNT(*) AS TOTAL FROM CARRENTAL_OWNER.CLIENTS`,
      [], queryOptions,
    );
    const financialResult = await connection.execute(
      `SELECT NVL(SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END), 0) AS TOTAL_RECEIVED,
              NVL(SUM(CASE
                WHEN p.status = 'COMPLETED'
                 AND p.payment_date >= TRUNC(SYSDATE, 'MM')
                 AND p.payment_date < ADD_MONTHS(TRUNC(SYSDATE, 'MM'), 1)
                THEN p.amount ELSE 0 END), 0) AS RECEIVED_THIS_MONTH
         FROM CARRENTAL_OWNER.PAYMENTS p`,
      [], queryOptions,
    );
    const outstandingResult = await connection.execute(
      `SELECT NVL(SUM(GREATEST(r.total_amount - NVL(paid.paid_amount, 0), 0)), 0) AS OUTSTANDING_BALANCE
         FROM CARRENTAL_OWNER.RENTALS r
         LEFT JOIN (
           SELECT rental_id, SUM(amount) AS paid_amount
             FROM CARRENTAL_OWNER.PAYMENTS
            WHERE status = 'COMPLETED'
            GROUP BY rental_id
         ) paid ON paid.rental_id = r.rental_id
        WHERE r.status IN ('ACTIVE', 'COMPLETED')`,
      [], queryOptions,
    );
    const revenueResult = await connection.execute(
      `SELECT TO_CHAR(TRUNC(payment_date, 'MM'), 'YYYY-MM') AS MONTH,
              SUM(amount) AS REVENUE
         FROM CARRENTAL_OWNER.PAYMENTS
        WHERE status = 'COMPLETED'
          AND payment_date >= TRUNC(SYSDATE, 'YYYY')
          AND payment_date < ADD_MONTHS(TRUNC(SYSDATE, 'YYYY'), 12)
        GROUP BY TRUNC(payment_date, 'MM')
        ORDER BY TRUNC(payment_date, 'MM')`,
      [], queryOptions,
    );
    const categoryResult = await connection.execute(
      `SELECT c.category_id AS CATEGORY_ID,
              c.category_name AS CATEGORY_NAME,
              COUNT(v.vehicle_id) AS COUNT
         FROM CARRENTAL_OWNER.CATEGORIES c
         LEFT JOIN CARRENTAL_OWNER.VEHICLES v ON v.category_id = c.category_id
        GROUP BY c.category_id, c.category_name
        ORDER BY c.category_name`,
      [], queryOptions,
    );
    const recentRentalsResult = await connection.execute(
      `SELECT r.RENTAL_ID AS RENTAL_ID,
              r.STATUS AS STATUS,
              r.START_DATE AS START_DATE,
              r.END_DATE AS END_DATE,
              r.CREATED_AT AS CREATED_AT,
              c.FIRST_NAME AS CLIENT_FIRST_NAME,
              c.LAST_NAME AS CLIENT_LAST_NAME,
              v.BRAND AS VEHICLE_BRAND,
              v.MODEL AS VEHICLE_MODEL
         FROM CARRENTAL_OWNER.RENTALS r
         JOIN CARRENTAL_OWNER.CLIENTS c ON c.CLIENT_ID = r.CLIENT_ID
         JOIN CARRENTAL_OWNER.VEHICLES v ON v.VEHICLE_ID = r.VEHICLE_ID
        ORDER BY r.CREATED_AT DESC, r.RENTAL_ID DESC
        FETCH FIRST 5 ROWS ONLY`,
      [], queryOptions,
    );
    const recentPaymentsResult = await connection.execute(
      `SELECT p.PAYMENT_ID AS PAYMENT_ID,
              p.AMOUNT AS AMOUNT,
              p.PAYMENT_DATE AS PAYMENT_DATE,
              p.METHOD AS METHOD,
              p.STATUS AS STATUS,
              c.FIRST_NAME AS CLIENT_FIRST_NAME,
              c.LAST_NAME AS CLIENT_LAST_NAME
         FROM CARRENTAL_OWNER.PAYMENTS p
         JOIN CARRENTAL_OWNER.RENTALS r ON r.RENTAL_ID = p.RENTAL_ID
         JOIN CARRENTAL_OWNER.CLIENTS c ON c.CLIENT_ID = r.CLIENT_ID
        ORDER BY p.PAYMENT_DATE DESC, p.PAYMENT_ID DESC
        FETCH FIRST 5 ROWS ONLY`,
      [], queryOptions,
    );

    const fleet = fleetResult.rows?.[0] ?? {};
    const rentals = rentalResult.rows?.[0] ?? {};
    const financial = financialResult.rows?.[0] ?? {};
    const outstanding = outstandingResult.rows?.[0] ?? {};
    const currentYear = new Date().getFullYear();
    const revenueByMonth = Array.from({ length: 12 }, (_, index) => {
      const month = `${currentYear}-${String(index + 1).padStart(2, '0')}`;
      const row = revenueResult.rows?.find((item) => item.MONTH === month);
      return { month, revenue: Number(row?.REVENUE ?? 0) };
    });

    response.json({
      data: {
        fleet: {
          total: Number(fleet.TOTAL ?? 0),
          available: Number(fleet.AVAILABLE ?? 0),
          rented: Number(fleet.RENTED ?? 0),
          maintenance: Number(fleet.MAINTENANCE ?? 0),
        },
        rentals: {
          total: Number(rentals.TOTAL ?? 0),
          active: Number(rentals.ACTIVE ?? 0),
          completed: Number(rentals.COMPLETED ?? 0),
          byStatus: rentalStatusesResult.rows ?? [],
        },
        clients: { total: Number(clientResult.rows?.[0]?.TOTAL ?? 0) },
        financial: {
          totalReceived: Number(financial.TOTAL_RECEIVED ?? 0),
          receivedThisMonth: Number(financial.RECEIVED_THIS_MONTH ?? 0),
          outstandingBalance: Number(outstanding.OUTSTANDING_BALANCE ?? 0),
        },
        revenueByMonth,
        vehiclesByCategory: categoryResult.rows ?? [],
        recent: {
          rentals: recentRentalsResult.rows ?? [],
          payments: recentPaymentsResult.rows ?? [],
        },
      },
      count: 1,
    });
  } catch (error) {
    console.error(`Failed to retrieve dashboard (${safeErrorCode(error)}).`);
    response.status(500).json({ error: { message: 'Unable to retrieve dashboard information.' } });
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
