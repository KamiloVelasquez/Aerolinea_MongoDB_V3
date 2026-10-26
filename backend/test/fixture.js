const schema=require('../scripts/full-schema/schema.json');
module.exports=async function(){
 const tables=Object.fromEntries(Object.entries(schema).map(([name,s])=>[name,[Object.fromEntries(Object.entries(s.columns).map(([k,type])=>[k,s.primary.includes(k)||s.foreign.some(f=>f[0]===k)?1:type.startsWith('decimal')?'123.40':type.startsWith('datetime')?'2026-10-25 18:00:00':type.startsWith('date')?'2099-10-25':type.startsWith('time')?'18:00:00':type.startsWith('int')?10:'Ficticio']))]]));
 const bcrypt=require('bcryptjs'),password=require('crypto').randomBytes(16).toString('hex'),hash=await bcrypt.hash(password,4);
 tables.usuarios=[{id:1,nombre:'Admin',email:'admin@example.test',password:hash,rol:'admin'},{id:2,nombre:'Usuario',email:'user@example.test',password:hash,rol:'user'},{id:3,nombre:'Otro',email:'other@example.test',password:hash,rol:'user'}];
 tables.aeropuertos=[{id_aeropuerto:1,nombre:'Origen',ciudad:'Bogotá',pais:'Colombia',codigo_iata:'BOG'},{id_aeropuerto:2,nombre:'Destino',ciudad:'Cali',pais:'Colombia',codigo_iata:'CLO'}];tables.rutas[0].id_aeropuerto_destino=2;tables.aviones[0].capacidad=3;tables.reservas[0].estado_actual='Confirmada';tables.pagos[0].estado_pago='Pagado';
 return {password,data:{tables,views:{vw_bi_test:[{total:'123.40'}]},nextIds:Object.fromEntries(Object.keys(tables).map(k=>[k,100]))}};
};
