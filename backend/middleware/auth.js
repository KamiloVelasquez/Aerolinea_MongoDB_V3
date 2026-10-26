const jwt = require('jsonwebtoken');
const { connect } = require('../config/db');
async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Token requerido' });
  let decoded;
  try { decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET, { algorithms: ['HS256'] }); }
  catch { return res.status(401).json({ error: 'Token inválido o expirado' }); }
  try {
    const { db } = await connect();
    const user = await db.collection('usuarios').findOne({ id: decoded.id }, { projection: { id: 1, rol: 1 } });
    if (!user) return res.status(401).json({ error: 'Usuario no disponible' });
    req.user = { id: user.id, rol: user.rol }; next();
  } catch (e) { next(e); }
}
function adminMiddleware(req, res, next) {
  if (req.user?.rol !== 'admin') return res.status(403).json({ error: 'Acceso denegado: se requiere rol admin' });
  next();
}
module.exports = { authMiddleware, adminMiddleware };
