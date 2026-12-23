import 'dotenv/config';
import oracledb from 'oracledb';

let pool;

export async function initializePool() {
  if (pool) return pool;

  const { ORACLE_USER, ORACLE_PASSWORD, ORACLE_CONNECT_STRING } = process.env;
  if (!ORACLE_USER || !ORACLE_PASSWORD || !ORACLE_CONNECT_STRING) {
    throw new Error('Set ORACLE_USER, ORACLE_PASSWORD, and ORACLE_CONNECT_STRING in backend/.env');
  }

  pool = await oracledb.createPool({
    user: ORACLE_USER,
    password: ORACLE_PASSWORD,
    connectString: ORACLE_CONNECT_STRING,
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
  });
  return pool;
}

export async function getConnection() {
  return (await initializePool()).getConnection();
}

export async function closePool() {
  if (pool) {
    await pool.close(10);
    pool = undefined;
  }
}
