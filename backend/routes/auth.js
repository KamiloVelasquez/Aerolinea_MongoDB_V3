const router = require('express').Router();
const { connect, nextId } = require('../config/db');
const { emailKey } = require('../config/validation');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
router.post('/register', async (req, res) => {
  const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
  const email = typeof req.body.email === 'string' ? emailKey(req.body.email) : '';
  const password = req.body.password;
  if (!nombre || nombre.length > 100 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 150 || typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: 'Revisa nombre, email y contraseña (mínimo 6 caracteres y máximo 72 bytes)' });
  }
  const { db } = await connect();
  const hash = await bcrypt.hash(password, 10);
  const id = await nextId(db, 'usuarios');
  try { await db.collection('usuarios').insertOne({ id, nombre, email, emailKey: email, password: hash, rol: 'user' }); }
  catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'El email ya está registrado' }); throw e; }
  res.status(201).json({ message: 'Usuario registrado exitosamente', id });
});
router.post('/login', async (req, res) => {
  if (typeof req.body.email !== 'string' || typeof req.body.password !== 'string') return res.status(400).json({ error: 'Email y contraseña son requeridos' });
  const { db } = await connect();
  const user = await db.collection('usuarios').findOne({ emailKey: emailKey(req.body.email) });
  if (!user || !await bcrypt.compare(req.body.password, user.password)) return res.status(401).json({ error: 'Credenciales incorrectas' });
  const token = jwt.sign({ id: user.id, rol: user.rol }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
  res.json({ token, user: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol } });
});
module.exports = router;
