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
    const result = await connection.execute(
      `SELECT v.VEHICLE_ID AS VEHICLE_ID,
              v.REGISTRATION_NUMBER AS REGISTRATION_NUMBER,
              v.BRAND AS BRAND,
              v.MODEL AS MODEL,
              v.MODEL_YEAR AS MODEL_YEAR,
              v.COLOR AS COLOR,
              v.IMAGE_URL AS IMAGE_URL,
              v.STATUS AS STATUS,
              v.CREATED_AT AS CREATED_AT,
              c.CATEGORY_NAME AS CATEGORY_NAME,
              c.DAILY_RATE AS DAILY_RATE
       FROM CARRENTAL_OWNER.VEHICLES v
       JOIN CARRENTAL_OWNER.CATEGORIES c ON c.CATEGORY_ID = v.CATEGORY_ID
       ORDER BY v.VEHICLE_ID`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    const vehicles = result.rows ?? [];
    response.json({ data: vehicles, count: vehicles.length });
  } catch (error) {
    console.error(`Failed to retrieve vehicles (${safeErrorCode(error)}).`);
    response.status(500).json({ error: { message: 'Unable to retrieve vehicles.' } });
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
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  const registrationNumber = typeof body.registrationNumber === 'string' ? body.registrationNumber.trim() : '';
  const categoryId = Number(body.categoryId);
  const modelYear = Number(body.modelYear);
  const color = typeof body.color === 'string' ? body.color.trim() : '';
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

  const invalid = !brand || brand.length > 60
    || !model || model.length > 80
    || !registrationNumber || registrationNumber.length > 30
    || !Number.isInteger(categoryId) || categoryId < 1
    || !Number.isInteger(modelYear) || modelYear < 1950 || modelYear > 2100
    || color.length > 40 || imageUrl.length > 1000;

  if (invalid) {
    return response.status(400).json({ error: { message: 'Check the required fields and their allowed values.' } });
  }

  let connection;
  try {
    connection = await getConnection();

    const categoryResult = await connection.execute(
      `SELECT CATEGORY_ID FROM CARRENTAL_OWNER.CATEGORIES WHERE CATEGORY_ID = :categoryId`,
      { categoryId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );
    if (!categoryResult.rows?.length) {
      return response.status(400).json({ error: { message: 'The selected vehicle category does not exist.' } });
    }

    await connection.execute(
      `INSERT INTO CARRENTAL_OWNER.VEHICLES
         (CATEGORY_ID, REGISTRATION_NUMBER, BRAND, MODEL, MODEL_YEAR, COLOR, IMAGE_URL)
       VALUES
         (:categoryId, :registrationNumber, :brand, :model, :modelYear, :color, :imageUrl)`,
      {
        categoryId,
        registrationNumber,
        brand,
        model,
        modelYear,
        color: color || null,
        imageUrl: imageUrl || null,
      },
      { autoCommit: true },
    );

    const createdResult = await connection.execute(
      `SELECT v.VEHICLE_ID AS VEHICLE_ID,
              v.REGISTRATION_NUMBER AS REGISTRATION_NUMBER,
              v.BRAND AS BRAND,
              v.MODEL AS MODEL,
              v.MODEL_YEAR AS MODEL_YEAR,
              v.COLOR AS COLOR,
              v.IMAGE_URL AS IMAGE_URL,
              v.STATUS AS STATUS,
              v.CREATED_AT AS CREATED_AT,
              c.CATEGORY_NAME AS CATEGORY_NAME,
              c.DAILY_RATE AS DAILY_RATE
       FROM CARRENTAL_OWNER.VEHICLES v
       JOIN CARRENTAL_OWNER.CATEGORIES c ON c.CATEGORY_ID = v.CATEGORY_ID
       WHERE v.REGISTRATION_NUMBER = :registrationNumber`,
      { registrationNumber },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    response.status(201).json({ data: createdResult.rows?.[0] ?? null, count: createdResult.rows?.length ?? 0 });
  } catch (error) {
    const code = safeErrorCode(error);
    console.error(`Failed to create vehicle (${code}).`);
    if (code === 'ORA-00001') {
      return response.status(409).json({ error: { message: 'A vehicle with this registration number already exists.' } });
    }
    response.status(500).json({ error: { message: 'Unable to create vehicle.' } });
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
