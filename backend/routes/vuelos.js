const router=require('express').Router();
const {connect,nextId,transaction}=require('../config/db');
const {authMiddleware,adminMiddleware}=require('../middleware/auth');
const {id}=require('../config/validation');
const join=(from,local,foreign,as)=>[{$lookup:{from,localField:local,foreignField:foreign,as}},{$unwind:{path:'$'+as,preserveNullAndEmptyArrays:true}}];
const flightPipeline=[...join('rutas','id_ruta','id_ruta','ruta'),...join('aeropuertos','ruta.id_aeropuerto_origen','id_aeropuerto','a'),...join('aeropuertos','ruta.id_aeropuerto_destino','id_aeropuerto','b'),{$project:{_id:0,id:'$id_vuelo',id_vuelo:1,id_ruta:1,id_avion:1,fecha_salida:1,hora_salida:1,duracion_minutos:1,origen:{$ifNull:['$a.ciudad','Sin origen']},destino:{$ifNull:['$b.ciudad','Sin destino']},origenCodigo:'$a.codigo_iata',destinoCodigo:'$b.codigo_iata'}}];
router.get('/',async(req,res)=>{const {db}=await connect();res.json(await db.collection('vuelos').aggregate([{$sort:{id_vuelo:-1}},...flightPipeline]).toArray());});
router.get('/tarifas',async(req,res)=>{const {db}=await connect();res.json(await db.collection('tarifas').find({precio:{$ne:null}},{projection:{_id:0}}).sort({id_tarifa:1}).toArray());});
router.get('/catalogos',authMiddleware,adminMiddleware,async(req,res)=>{const {db}=await connect();res.json({rutas:await db.collection('rutas').find({},{projection:{_id:0}}).toArray(),aviones:await db.collection('aviones').find({},{projection:{_id:0}}).toArray()});});
router.post('/',authMiddleware,adminMiddleware,async(req,res)=>{
 const {id_ruta,id_avion,fecha_salida,hora_salida,duracion_minutos}=req.body;
 if(!id(id_ruta)||!id(id_avion)||typeof fecha_salida!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(fecha_salida)||Number.isNaN(Date.parse(fecha_salida))||new Date(fecha_salida).toISOString().slice(0,10)!==fecha_salida||typeof hora_salida!=='string'||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(hora_salida)||!Number.isInteger(duracion_minutos)||duracion_minutos<=0)return res.status(400).json({error:'Revisa ruta, avión, fecha, hora HH:MM:SS y duración positiva'});
 const result=await transaction(async(db,session)=>{
  if(!await db.collection('rutas').findOne({id_ruta:Number(id_ruta)},{session})||!await db.collection('aviones').findOne({id_avion:Number(id_avion)},{session}))return null;
  const n=await nextId(db,'vuelos',session);await db.collection('vuelos').insertOne({id_vuelo:n,id_ruta:Number(id_ruta),id_avion:Number(id_avion),fecha_salida,hora_salida,duracion_minutos},{session});return n;
 });
 if(!result)return res.status(400).json({error:'Ruta o avión inexistente'});res.status(201).json({id:result,message:'Vuelo creado'});
});
router.delete('/:id',authMiddleware,adminMiddleware,async(req,res)=>{
 const n=id(req.params.id);if(!n)return res.status(400).json({error:'ID inválido'});
 const result=await transaction(async(db,session)=>{
  const v=await db.collection('vuelos').updateOne({id_vuelo:n},{$inc:{_revision:1}},{session});if(!v.matchedCount)return 404;
  for(const table of ['reservas','vuelo_tripulacion'])if(await db.collection(table).findOne({id_vuelo:n},{session}))return 409;
  await db.collection('vuelos').deleteOne({id_vuelo:n},{session});return 200;
 });res.status(result).json(result===200?{message:'Vuelo eliminado'}:{error:result===409?'El vuelo tiene reservas o tripulación; se conserva su historial':'Vuelo no encontrado'});
});
module.exports=router;
