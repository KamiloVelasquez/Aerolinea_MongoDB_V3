const { MongoClient } = require('mongodb');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
let client, promise;
async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI');
  if (!process.env.MONGODB_DB || !/^[A-Za-z0-9_-]+$/.test(process.env.MONGODB_DB)) throw new Error('MONGODB_DB no válido');
  if (!promise) {
    client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 10000 });
    promise = client.connect().catch(async () => { promise = null; await client.close().catch(() => {}); throw new Error('No se pudo conectar a MongoDB'); });
  }
  await promise;
  return { client, db: client.db(process.env.MONGODB_DB) };
}
async function initializeDatabase() {
  const { db } = await connect();
  const schema = require('../scripts/full-schema/schema.json');
  const marker = await db.collection('migration').findOne({ _id: 'full-schema-v1', purpose: 'application-v3' });
  if (!marker) throw new Error('Importa primero el esquema completo con migrate:apply en una base nueva');
  for (const [name, spec] of Object.entries(schema)) {
    await db.collection(name).createIndex(Object.fromEntries(spec.primary.map(k=>[k,1])), {unique:true});
    for (const [field] of spec.foreign) await db.collection(name).createIndex({[field]:1});
  }
  await db.collection('usuarios').createIndex({ emailKey: 1 }, { unique: true });
  await db.collection('reservas').createIndex({ usuario_id:1 });
  return db;
}
async function nextId(db, name, session) {
  const row = await db.collection('counters').findOneAndUpdate({ _id: name }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after', session });
  return row.value;
}
async function transaction(fn) {
  const { client, db } = await connect();
  const session = client.startSession();
  try { return await session.withTransaction(() => fn(db, session)); } finally { await session.endSession(); }
}
async function close() { if (client) await client.close(); client = null; promise = null; }
module.exports = { connect, initializeDatabase, nextId, transaction, close };
