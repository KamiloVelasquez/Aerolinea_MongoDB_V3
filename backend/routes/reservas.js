const router=require('express').Router();
const {connect,nextId,transaction}=require('../config/db');
const {id}=require('../config/validation');
const {authMiddleware,adminMiddleware}=require('../middleware/auth');
const join=(from,local,foreign,as)=>[{$lookup:{from,localField:local,foreignField:foreign,as}},{$unwind:{path:'$'+as,preserveNullAndEmptyArrays:true}}];
async function list(filter,admin,skip=0,limit=100){
 const {db}=await connect();return db.collection('reservas').aggregate([{$match:filter},{$sort:{id_reserva:-1}},{$skip:skip},{$limit:limit},...join('vuelos','id_vuelo','id_vuelo','v'),...join('rutas','v.id_ruta','id_ruta','r'),...join('aeropuertos','r.id_aeropuerto_origen','id_aeropuerto','a'),...join('aeropuertos','r.id_aeropuerto_destino','id_aeropuerto','b'),...join('tarifas','id_tarifa','id_tarifa','t'),...join('pasajeros','id_pasajero','id_pasajero','p'),{$project:{_id:0,id:'$id_reserva',vuelo_id:'$id_vuelo',id_tarifa:1,fecha_reserva:1,estado_actual:1,fecha_salida:'$v.fecha_salida',hora_salida:'$v.hora_salida',origen:{$ifNull:['$a.ciudad','Sin origen']},destino:{$ifNull:['$b.ciudad','Sin destino']},origenCodigo:'$a.codigo_iata',destinoCodigo:'$b.codigo_iata',precio:{$ifNull:['$precio_reservado','$t.precio']},tipo_tarifa:'$t.tipo_tarifa',pasajero_nombre:'$p.nombre',pasajero_apellido:'$p.apellido',...(admin?{usuario_id:1,id_pasajero:1}:{} )}}]).toArray();
}
router.get('/',authMiddleware,adminMiddleware,async(req,res)=>{
 const page=Math.max(1,Math.min(100000,parseInt(req.query.page)||1));const {db}=await connect();res.json({items:await list({},true,(page-1)*100),page,total:await db.collection('reservas').countDocuments()});
});
router.get('/mis-reservas',authMiddleware,async(req,res)=>res.json(await list({usuario_id:req.user.id},false,0,1000)));
router.post('/',authMiddleware,async(req,res)=>{
 const vuelo=id(req.body.vuelo_id),tarifa=id(req.body.id_tarifa);
 const nombre=typeof req.body.nombre==='string'?req.body.nombre.trim():'',apellido=typeof req.body.apellido==='string'?req.body.apellido.trim():'';
 if(!vuelo||!tarifa||!nombre||!apellido||nombre.length>100||apellido.length>100)return res.status(400).json({error:'Selecciona vuelo y tarifa e indica nombre y apellido del pasajero'});
 const result=await transaction(async(db,session)=>{
  const v=await db.collection('vuelos').findOneAndUpdate({id_vuelo:vuelo},{$inc:{_revision:1}},{session,returnDocument:'after'});
  const t=await db.collection('tarifas').findOne({id_tarifa:tarifa},{session});
  if(!v||!t||t.precio===null||Number(t.precio)<0)return {status:400,error:'Vuelo o tarifa no disponible'};
  if(!v.fecha_salida||v.fecha_salida<new Date().toISOString().slice(0,10))return {status:409,error:'El vuelo ya no admite reservas por su fecha de salida'};
  const plane=await db.collection('aviones').findOne({id_avion:v.id_avion},{session});
  const used=await db.collection('reservas').countDocuments({id_vuelo:vuelo,estado_actual:{$ne:'Cancelada'}},{session});
  if(!plane||!Number.isInteger(plane.capacidad)||used>=plane.capacidad)return {status:409,error:'No hay capacidad disponible'};
  const p=await nextId(db,'pasajeros',session),n=await nextId(db,'reservas',session),h=await nextId(db,'historial_estados',session);
  const now=new Date().toISOString();
  // New passenger only. Never claim a historical record by email or matching numeric ID.
  await db.collection('pasajeros').insertOne({id_pasajero:p,nombre,apellido,email:null,telefono:null,fecha_nacimiento:null},{session});
  await db.collection('reservas').insertOne({id_reserva:n,id_pasajero:p,id_vuelo:vuelo,id_tarifa:tarifa,fecha_reserva:now.slice(0,10),estado_actual:'Pendiente',usuario_id:req.user.id,precio_reservado:t.precio},{session});
  await db.collection('historial_estados').insertOne({id_historial:h,id_reserva:n,estado:'Pendiente',fecha_cambio:now.slice(0,19).replace('T',' '),observaciones:'Reserva creada desde la aplicación; no implica pago'},{session});
  return {status:201,reservaId:n,message:'Reserva registrada, pendiente de pago'};
 });const {status,...body}=result;res.status(status).json(body);
});
router.delete('/:id',authMiddleware,async(req,res)=>{
 const n=id(req.params.id);if(!n)return res.status(400).json({error:'ID inválido'});
 const result=await transaction(async(db,session)=>{
  const r=await db.collection('reservas').findOneAndUpdate({id_reserva:n,...(req.user.rol==='admin'?{}:{usuario_id:req.user.id})},{$inc:{_revision:1}},{session,returnDocument:'after'});
  if(!r)return 404;if(r.estado_actual==='Cancelada')return 200;
  if(await db.collection('pagos').findOne({id_reserva:n,estado_pago:'Pagado'},{session}))return 409;
  await db.collection('reservas').updateOne({id_reserva:n},{$set:{estado_actual:'Cancelada'}},{session});
  await db.collection('historial_estados').insertOne({id_historial:await nextId(db,'historial_estados',session),id_reserva:n,estado:'Cancelada',fecha_cambio:new Date().toISOString().slice(0,19).replace('T',' '),observaciones:'Cancelada desde la aplicación; registros conservados'},{session});return 200;
 });res.status(result).json(result===200?{message:'Reserva cancelada; historial conservado'}:{error:result===409?'La reserva tiene pagos confirmados; requiere gestión administrativa del pago':'Reserva no encontrada o no autorizada'});
});
module.exports=router;
