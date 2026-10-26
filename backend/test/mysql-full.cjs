const mysql=require('mysql2/promise'),assert=require('node:assert/strict');
const {MongoMemoryReplSet}=require('mongodb-memory-server');const lib=require('../scripts/full-schema/migration');
(async()=>{let source,repl;const mongo=require('../config/db');try{
 source=await mysql.createConnection({socketPath:process.env.MYSQL_TEST_SOCKET,user:'root',dateStrings:true,decimalNumbers:false,supportBigNumbers:true,bigNumberStrings:true});
 const name='qa_full_'+Date.now();await source.query('CREATE DATABASE ?? CHARACTER SET utf8mb4',[name]);await source.query('USE ??',[name]);
 for(const [name,s] of Object.entries(lib.schema)){
  const columns=Object.entries(s.columns).map(([k,type])=>'`'+k+'` '+type.replace(/,$/,''));
  columns.push('PRIMARY KEY ('+s.primary.map(k=>'`'+k+'`').join(',')+')');await source.query('CREATE TABLE `'+name+'` ('+columns.join(',')+') ENGINE=InnoDB');
 }
 const {data}=await require('./fixture')();
 for(const [name,rows] of Object.entries(data.tables)){for(const r of rows)await source.query('INSERT INTO ?? SET ?',[name,r]);if(lib.schema[name].auto)await source.query('ALTER TABLE ?? AUTO_INCREMENT = 100',[name]);}
 await source.query('CREATE VIEW vw_bi_test AS SELECT SUM(monto) AS total FROM pagos');
 const original=await lib.readSource(source);assert.equal(original.tables.pagos[0].monto,'123.40');assert.equal(original.tables.vuelos[0].fecha_salida,'2099-10-25');assert.equal(original.nextIds.reservas,100);
 repl=await MongoMemoryReplSet.create({replSet:{count:1}});process.env.MONGODB_URI=repl.getUri();process.env.MONGODB_DB='mysql_full';const {client,db}=await mongo.connect();await lib.importData(client,db,original);await mongo.initializeDatabase();await lib.verifyData(db,original);assert.deepEqual(await lib.readSource(source),original);
 await source.query('ALTER TABLE vuelos ADD unexpected INT');await assert.rejects(lib.readSource(source),/Columnas/);
 console.log('PASS MySQL 8 real -> MongoDB real: 12 tablas, vista, fechas, decimales, AUTO_INCREMENT, snapshot de solo lectura, origen intacto y bloqueo de columna desconocida. Datos ficticios.');
 }finally{if(source)await source.end();await mongo.close();if(repl)await repl.stop();}
})().catch(e=>{console.error(e.name+': '+e.message);process.exitCode=1;});
