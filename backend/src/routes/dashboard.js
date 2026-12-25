import { Router } from 'express';
import { getPool } from '../config/database.js';
const router = Router();
router.get('/', async (_req, res) => {
  try {
    const db = getPool();
    const [fleet, rentals, byStatus, clients, financial, outstanding, revenue, categories, recentRentals, recentPayments] = await Promise.all([
      db.query(`SELECT COUNT(*) AS "TOTAL",COUNT(*) FILTER (WHERE status='AVAILABLE') AS "AVAILABLE",COUNT(*) FILTER (WHERE status='RENTED') AS "RENTED",COUNT(*) FILTER (WHERE status='MAINTENANCE') AS "MAINTENANCE" FROM vehicles`),
      db.query(`SELECT COUNT(*) AS "TOTAL",COUNT(*) FILTER (WHERE status='ACTIVE') AS "ACTIVE",COUNT(*) FILTER (WHERE status='COMPLETED') AS "COMPLETED" FROM rentals`),
      db.query('SELECT status AS "STATUS",COUNT(*) AS "COUNT" FROM rentals GROUP BY status ORDER BY status'),
      db.query('SELECT COUNT(*) AS "TOTAL" FROM clients'),
      db.query(`SELECT COALESCE(SUM(amount) FILTER (WHERE status='COMPLETED'),0) AS "TOTAL_RECEIVED",COALESCE(SUM(amount) FILTER (WHERE status='COMPLETED' AND payment_date >= date_trunc('month',CURRENT_DATE) AND payment_date < date_trunc('month',CURRENT_DATE)+INTERVAL '1 month'),0) AS "RECEIVED_THIS_MONTH" FROM payments`),
      db.query(`SELECT COALESCE(SUM(GREATEST(r.total_amount-COALESCE(p.paid_amount,0),0)),0) AS "OUTSTANDING_BALANCE" FROM rentals r LEFT JOIN (SELECT rental_id,SUM(amount) AS paid_amount FROM payments WHERE status='COMPLETED' GROUP BY rental_id) p USING (rental_id) WHERE r.status IN ('ACTIVE','COMPLETED')`),
      db.query(`SELECT to_char(date_trunc('month',payment_date),'YYYY-MM') AS "MONTH",SUM(amount) AS "REVENUE" FROM payments WHERE status='COMPLETED' AND payment_date >= date_trunc('year',CURRENT_DATE) AND payment_date < date_trunc('year',CURRENT_DATE)+INTERVAL '1 year' GROUP BY date_trunc('month',payment_date) ORDER BY date_trunc('month',payment_date)`),
      db.query(`SELECT c.category_id AS "CATEGORY_ID",c.category_name AS "CATEGORY_NAME",COUNT(v.vehicle_id) AS "COUNT" FROM categories c LEFT JOIN vehicles v USING (category_id) GROUP BY c.category_id,c.category_name ORDER BY c.category_name`),
      db.query(`SELECT r.rental_id AS "RENTAL_ID",r.status AS "STATUS",r.start_date AS "START_DATE",r.end_date AS "END_DATE",r.created_at AS "CREATED_AT",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME",v.brand AS "VEHICLE_BRAND",v.model AS "VEHICLE_MODEL" FROM rentals r JOIN clients c USING (client_id) JOIN vehicles v USING (vehicle_id) ORDER BY r.created_at DESC,r.rental_id DESC LIMIT 5`),
      db.query(`SELECT p.payment_id AS "PAYMENT_ID",p.amount AS "AMOUNT",p.payment_date AS "PAYMENT_DATE",p.method AS "METHOD",p.status AS "STATUS",c.first_name AS "CLIENT_FIRST_NAME",c.last_name AS "CLIENT_LAST_NAME" FROM payments p JOIN rentals r USING (rental_id) JOIN clients c USING (client_id) ORDER BY p.payment_date DESC,p.payment_id DESC LIMIT 5`),
    ]);
    const f = fleet.rows[0], r = rentals.rows[0], money = financial.rows[0];
    const year = new Date().getFullYear();
    const revenueByMonth = Array.from({ length: 12 }, (_, i) => { const month = `${year}-${String(i + 1).padStart(2, '0')}`; const row = revenue.rows.find((item) => item.MONTH === month); return { month, revenue: Number(row?.REVENUE ?? 0) }; });
    res.json({ data: { fleet: { total: Number(f.TOTAL), available: Number(f.AVAILABLE), rented: Number(f.RENTED), maintenance: Number(f.MAINTENANCE) }, rentals: { total: Number(r.TOTAL), active: Number(r.ACTIVE), completed: Number(r.COMPLETED), byStatus: byStatus.rows }, clients: { total: Number(clients.rows[0].TOTAL) }, financial: { totalReceived: Number(money.TOTAL_RECEIVED), receivedThisMonth: Number(money.RECEIVED_THIS_MONTH), outstandingBalance: Number(outstanding.rows[0].OUTSTANDING_BALANCE) }, revenueByMonth, vehiclesByCategory: categories.rows, recent: { rentals: recentRentals.rows, payments: recentPayments.rows } }, count: 1 });
  } catch (error) { console.error(`Failed to retrieve dashboard (${error?.code || 'UNKNOWN'}).`); res.status(500).json({ error: { message: 'Unable to retrieve dashboard information.' } }); }
});
export default router;
