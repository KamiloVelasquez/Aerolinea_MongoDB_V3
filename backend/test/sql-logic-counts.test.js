const {test}=require('node:test');
const assert=require('node:assert/strict');
const {schema,readSource}=require('../scripts/full-schema/migration');
function connection(counts){
 return {async query(sql){
  if(sql.includes('information_schema.TABLES'))return [Object.keys(schema).map(name=>({name,engine:'InnoDB',nextId:1}))];
  if(sql.includes('information_schema.COLUMNS'))return [Object.entries(schema).flatMap(([t,s])=>Object.keys(s.columns).map(c=>({t,c})))];
  for(const key of ['TRIGGERS','ROUTINES','EVENTS'])if(sql.includes('information_schema.'+key))return [[{n:counts[key]}]];
  if(sql.includes('information_schema.VIEWS')||sql.startsWith('SELECT *'))return [[]];
  return [[]];
 },async commit(){},async rollback(){}};
}
test('COUNT(*) cero, texto o número, no bloquea esquema vacío',async()=>{
 for(const zero of ['0',0]){const result=await readSource(connection({TRIGGERS:zero,ROUTINES:zero,EVENTS:zero}));assert.equal(Object.keys(result.tables).length,12);}
});
test('cada categoría con objetos sigue bloqueada; metadata inválida también',async()=>{
 for(const key of ['TRIGGERS','ROUTINES','EVENTS'])for(const count of ['1',1,null,undefined]){
  await assert.rejects(readSource(connection({TRIGGERS:'0',ROUTINES:'0',EVENTS:'0',[key]:count})),/lógica SQL/);
 }
});
