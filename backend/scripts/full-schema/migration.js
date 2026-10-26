// Exact source preservation in an isolated MongoDB database; not the web app schema.
const schema = require('./schema.json');
const crypto = require('node:crypto');
const keys = Object.keys(schema);
const canonical = row => JSON.stringify(Object.keys(row).sort().map(k => [k,row[k]]));
const digest = rows => crypto.createHash('sha256').update(rows.map(canonical).sort().join('\n')).digest('hex');
function validate(data) {
 if (Object.keys(data.tables).sort().join() !== [...keys].sort().join()) throw Error('El esquema no coincide con las 12 tablas revisadas');
 for (const name of keys) {
  const spec = schema[name], seen = new Set();
  for (const row of data.tables[name]) {
   if (Object.keys(row).sort().join() !== Object.keys(spec.columns).sort().join()) throw Error(`Columnas diferentes en ${name}`);
   if (spec.primary.some(k => !Number.isSafeInteger(row[k]))) throw Error(`Identificador inválido en ${name}`);
   const pk = JSON.stringify(spec.primary.map(k => row[k]));
   if (seen.has(pk)) throw Error(`Identificador duplicado en ${name}`); seen.add(pk);
   for (const [k,type] of Object.entries(spec.columns)) {
    if (row[k] === null) { if (type.includes('NOT NULL')) throw Error(`Campo obligatorio nulo en ${name}`); continue; }
    if (type.startsWith('decimal') && (typeof row[k] !== 'string' || !/^-?\d{1,8}\.\d{2}$/.test(row[k]))) throw Error(`Decimal incompatible en ${name}`);
    if (/^(date|time)/.test(type) && typeof row[k] !== 'string') throw Error(`Fecha requiere lectura textual en ${name}`);
   }
  }
  for (const [field,parent,parentField] of spec.foreign) {
   const ids = new Set(data.tables[parent].map(r => r[parentField]));
   if (data.tables[name].some(r => r[field] !== null && !ids.has(r[field]))) throw Error(`Relación rota en ${name}.${field}`);
  }
 }
 const emails=new Set();
 for(const u of data.tables.usuarios){
  if(typeof u.email!=='string'||!u.email.trim()||typeof u.password!=='string'||!/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(u.password)) throw Error('Usuarios con email o hash bcrypt inválido; revisar sin convertir contraseñas');
  const key=u.email.trim().toLowerCase(); if(emails.has(key)) throw Error('Usuarios con emails duplicados normalizados');emails.add(key);
 }
 return Object.fromEntries(keys.map(k => [k,data.tables[k].length]));
}
async function readSource(source) {
 const [tables] = await source.query("SELECT TABLE_NAME AS name, ENGINE AS engine, AUTO_INCREMENT AS nextId FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 if (tables.map(t=>t.name).sort().join() !== [...keys].sort().join()) throw Error('El esquema no coincide con las 12 tablas revisadas');
 if (tables.some(t=>t.engine!=='InnoDB')) throw Error('La lectura requiere InnoDB');
 const [columns] = await source.query('SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()');
 for (const name of keys) if(columns.filter(c=>c.t===name).map(c=>c.c).sort().join()!==Object.keys(schema[name].columns).sort().join()) throw Error(`Columnas diferentes en ${name}`);
 const [triggers] = await source.query('SELECT COUNT(*) AS n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()');
 const [routines] = await source.query('SELECT COUNT(*) AS n FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()');
 const [events] = await source.query('SELECT COUNT(*) AS n FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE()');
 if ([triggers, routines, events].some(rows => String(rows[0]?.n) !== '0')) throw Error('El esquema contiene lógica SQL pendiente de revisión');
 const [views] = await source.query('SELECT TABLE_NAME AS name FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE()');
 await source.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
 await source.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
 try {
  const data = { tables:{}, views:{}, nextIds:Object.fromEntries(tables.map(t=>[t.name,Number(t.nextId||1)])) };
  for(const name of keys) [data.tables[name]]=await source.query('SELECT * FROM ??',[name]);
  // SQL is evaluated by the source server, never reconstructed from uploaded dumps.
  for(const {name} of views) {
   if(!/^vw_bi_[a-z_]+$/.test(name)) throw Error('Vista no reconocida');
   [data.views[name]]=await source.query('SELECT * FROM ??',[name]);
  }
  validate(data); await source.commit(); return data;
 } catch(e) { await source.rollback(); throw e; }
}
async function importData(client,db,data) {
 validate(data);
 if((await db.listCollections().toArray()).length) throw Error('Destino no vacío; use una base de archivo nueva');
 const session=client.startSession();
 try {
  await session.withTransaction(async()=>{
   // The marker conflicts with a concurrent import; all inserts roll back on failure.
   await db.collection('migration').insertOne({_id:'full-schema-v1',purpose:'application-v3',counts:validate(data),nextIds:data.nextIds},{session});
   for(const [name,rows] of Object.entries(data.tables)) {
    if(rows.length) await db.collection(name).insertMany(rows.map(r=>name==='usuarios'?{...r,emailKey:r.email.trim().toLowerCase()}:{...r}),{session});
    const spec=schema[name]; if(spec.auto) await db.collection('counters').insertOne({_id:name,value:Math.max((data.nextIds[name]||1)-1,...rows.map(r=>r[spec.auto]),0)},{session});
   }
   for(const [name,rows] of Object.entries(data.views)) if(rows.length) await db.collection('snapshot_'+name).insertMany(rows.map(r=>({...r})),{session});
   await db.collection('migration').updateOne({_id:'full-schema-v1'},{$set:{hashes:Object.fromEntries([...Object.entries(data.tables),...Object.entries(data.views).map(([k,v])=>['snapshot_'+k,v])].map(([k,v])=>[k,digest(v)]))}},{session});
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});
 } finally { await session.endSession(); }
}
async function verifyData(db,data) {
 validate(data);
 const marker=await db.collection('migration').findOne({_id:'full-schema-v1'});
 if(!marker || canonical(marker.nextIds)!==canonical(data.nextIds)) throw Error('Verificación fallida: metadatos');
 for(const [name,rows] of [...Object.entries(data.tables),...Object.entries(data.views).map(([k,v])=>['snapshot_'+k,v])]) {
  const projection=schema[name]?{_id:0,...Object.fromEntries(Object.keys(schema[name].columns).map(k=>[k,1]))}:{_id:0};
  const actual=await db.collection(name).find({},{projection}).toArray();
  if(name==='usuarios'){ const users=await db.collection(name).find({}).toArray(); if(users.some(u=>u.emailKey!==u.email.trim().toLowerCase())) throw Error('Verificación fallida en usuarios: email'); }
  if(schema[name]?.auto){ const expected=Math.max((data.nextIds[name]||1)-1,...rows.map(r=>r[schema[name].auto]),0);const counter=await db.collection('counters').findOne({_id:name});if(!counter||counter.value!==expected)throw Error('Verificación fallida en '+name+': contador'); }
  if(digest(actual)!==digest(rows) || marker.hashes[name]!==digest(rows)) throw Error(`Verificación fallida en ${name}`);
 }
 return validate(data);
}
module.exports={schema,validate,digest,readSource,importData,verifyData};
