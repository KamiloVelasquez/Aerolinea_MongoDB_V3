require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const database = require('./config/db');
const app = express();
const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use(cors({ origin(origin, done) { done(null, !origin || origins.includes(origin)); } }));
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) return res.status(503).json({ error: 'Configura JWT_SECRET de al menos 32 caracteres en el backend' });
  next();
});
app.get('/api/health', async (req, res) => { const { db } = await database.connect(); await db.command({ ping: 1 }); res.json({ ok: true, database: 'mongodb' }); });
app.use('/api', async (req,res,next) => { const {db}=await database.connect(); if(!await db.collection('migration').findOne({_id:'full-schema-v1',purpose:'application-v3'})) return res.status(503).json({error:'La base no tiene la importación completa de versión 3'}); next(); });
app.use('/api/auth', require('./routes/auth'));
app.use('/api/vuelos', require('./routes/vuelos'));
app.use('/api/reservas', require('./routes/reservas'));
app.use('/api/admin', require('./routes/admin'));
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use((error, req, res, next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON no válido' });
  console.error('Operación fallida:', error.name || 'Error'); // Never log payloads, URIs or credentials.
  res.status(503).json({ error: 'No se pudo completar la operación. Revisa conexión, índices y configuración de MongoDB.' });
});
if (require.main === module && !process.env.VERCEL) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) { console.error('Falta JWT_SECRET seguro (mínimo 32 caracteres).'); process.exitCode = 1; }
  else database.initializeDatabase().then(() => app.listen(process.env.PORT || 5000, () => console.log('API disponible en el puerto configurado'))).catch(() => { console.error('No se pudo iniciar MongoDB. Revisa la configuración.'); process.exitCode = 1; database.close(); });
}
module.exports = app;
