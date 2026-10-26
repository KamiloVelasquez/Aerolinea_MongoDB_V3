// Read-only diagnostic. Never print URI, hostnames, driver messages or records.
require('dotenv').config({path:require('path').join(__dirname,'../.env'),quiet:true});
const {MongoClient}=require('mongodb');
const allowedNames=new Set(['MongoParseError','MongoServerError','MongoServerSelectionError','MongoNetworkError','MongoNetworkTimeoutError','MongoInvalidArgumentError','MongoAPIError','TypeError']);
const allowedCodes=new Set(['ENOTFOUND','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EAI_AGAIN','ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ECONNABORTED']);
function describe(error){
 const name=allowedNames.has(error?.name)?error.name:'Error';
 const code=Number.isSafeInteger(error?.code)||allowedCodes.has(error?.code)?error.code:'no_disponible';
 console.log('Tipo:',name,'Código:',code);
 const candidates=[error?.cause,...(error?.reason?.servers instanceof Map?[...error.reason.servers.values()].map(s=>s.error):[])];
 for(const e of candidates){if(!e)continue;const c=Number.isSafeInteger(e.code)||allowedCodes.has(e.code)?e.code:null;if(c!==null)console.log('Código de causa:',c);}
 const hints={18:'Autenticación rechazada: revise usuario y contraseña de Database Access.',13:'Permisos insuficientes para esta operación.',8000:'Atlas rechazó la operación; revisar autenticación y permisos.',ENOTFOUND:'No se pudo resolver DNS; revise la URI y conexión.',ECONNREFUSED:'Conexión rechazada.',ETIMEDOUT:'Conexión agotó el tiempo de espera.'};
 if(hints[code])console.log(hints[code]);
}
async function run(){
 let client,stage='configuración';
 try{
  console.log('Diagnóstico de solo lectura; no crea colecciones ni modifica datos.');
  console.log('URI definida:',Boolean(process.env.MONGODB_URI?.trim()));
  console.log('Nombre de base válido:',Boolean(process.env.MONGODB_DB&&/^[A-Za-z0-9_-]+$/.test(process.env.MONGODB_DB)));
  if(!process.env.MONGODB_URI?.trim()||!process.env.MONGODB_DB||!/^[A-Za-z0-9_-]+$/.test(process.env.MONGODB_DB)){console.log('Complete MONGODB_URI y MONGODB_DB en backend/.env.');process.exitCode=1;return;}
  stage='interpretar URI';client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000,connectTimeoutMS:10000});
  stage='conectar';await client.connect();const db=client.db(process.env.MONGODB_DB);
  stage='ping';await db.command({ping:1});console.log('Conexión y ping: OK');
  stage='consultar colecciones';const collections=await db.listCollections({},{nameOnly:true}).toArray();console.log('Colecciones existentes:',collections.length);
  stage='consultar marcador';const marker=await db.collection('migration').findOne({_id:'full-schema-v1'},{projection:{_id:1,purpose:1}});
  console.log('Marcador de importación V3:',marker?.purpose==='application-v3'?'presente':marker?'otro tipo':'ausente');
  if(marker?.purpose==='application-v3')console.log('No repita apply. Siguiente revisión: migrate:verify y después db:init si procede.');
  else if(collections.length)console.log('Hay colecciones sin marcador V3; no borre ni repita apply antes de revisar.');
  else console.log('Destino sin colecciones en el momento de esta consulta.');
  stage='consultar topología';const hello=await db.command({hello:1});console.log('Replica set o mongos:',Boolean(hello.setName||hello.msg==='isdbgrid'));
  console.log('Diagnóstico terminado. Esto NO prueba permisos de escritura ni una transacción.');
 }catch(error){console.log('Etapa fallida:',stage);describe(error);process.exitCode=1;}
 finally{if(client)await client.close();}
}
if(require.main===module)run();
module.exports={describe};
