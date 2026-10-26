require('dotenv').config({path:require('path').join(__dirname,'../../.env')});
const mysql=require('mysql2/promise');
const {MongoClient}=require('mongodb');
const lib=require('./migration');
async function main(){
 const mode=process.argv[2]||'check';
 if(!['check','apply','verify'].includes(mode)||process.argv.length>3) throw Error('Use check, apply o verify');
 if(!process.env.DB_USER||!process.env.DB_NAME) throw Error('Configure DB_USER y DB_NAME');
 const source=await mysql.createConnection({host:process.env.DB_HOST||'localhost',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASS||'',database:process.env.DB_NAME,dateStrings:true,decimalNumbers:false,supportBigNumbers:true,bigNumberStrings:true,charset:'utf8mb4',...(process.env.DB_SSL_CA?{ssl:{ca:require('fs').readFileSync(process.env.DB_SSL_CA),rejectUnauthorized:true}}:{})});
 let client;
 try {
  const data=await lib.readSource(source);
  console.log('Tablas validadas:',lib.validate(data));
  console.log('Vistas para instantánea:',Object.keys(data.views).length);
  if(mode==='check'){console.log('Diagnóstico sin escrituras. Detenga la app de origen antes de aplicar.');return;}
  const name=process.env.MONGODB_DB;
  if(!name||!/^[A-Za-z0-9_-]+$/.test(name)) throw Error('Configure MONGODB_DB con una base nueva y vacía');
  client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});await client.connect();const db=client.db(name);
  if(mode==='apply')await lib.importData(client,db,data);
  console.log('Comparación campo por campo aprobada:',await lib.verifyData(db,data));
  if(mode==='apply') { await require('../../config/db').initializeDatabase(); await require('../../config/db').close(); }
  console.log('Datos conservados. Las vistas BI importadas son instantáneas; el informe externo de Power BI no se reconfigura automáticamente.');
 }finally{await source.end();if(client)await client.close();await require('../../config/db').close();}
}
main().catch(e=>{const safe=/^(El esquema|La lectura|Columnas|Identificador|Usuarios con|Campo obligatorio|Decimal incompatible|Fecha requiere|Relación rota|Vista no|Destino no|Verificación fallida|Configure |Use )/.test(e.message);console.error(safe?e.message:'Proceso detenido; revise conexión, permisos y soporte de transacciones. No se muestran credenciales ni registros.');process.exitCode=1;});
