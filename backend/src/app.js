import express from 'express';
import cors from 'cors';
import clientsRouter from './routes/clients.js';
import vehiclesRouter from './routes/vehicles.js';
import categoriesRouter from './routes/categories.js';
import rentalsRouter from './routes/rentals.js';
import contractsRouter from './routes/contracts.js';
import paymentsRouter from './routes/payments.js';
import dashboardRouter from './routes/dashboard.js';
import settingsRouter from './routes/settings.js';

const app = express();

app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/clients', clientsRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/rentals', rentalsRouter);
app.use('/api/contracts', contractsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/settings', settingsRouter);

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', service: 'car-rental-api' });
});

export default app;
