const router=require('express').Router();
const {connect}=require('../config/db');
const {authMiddleware,adminMiddleware}=require('../middleware/auth');
router.use(authMiddleware,adminMiddleware);
router.get('/resumen',async(req,res)=>{
 const {db}=await connect();const schema=require('../scripts/full-schema/schema.json');const counts={};
 for(const name of Object.keys(schema))counts[name]=await db.collection(name).countDocuments();
 const marker=await db.collection('migration').findOne({_id:'full-schema-v1'});
 res.json({counts,instantaneas:Object.keys(marker?.hashes||{}).filter(k=>k.startsWith('snapshot_'))});
});
router.get('/instantanea/:name',async(req,res)=>{
 const {db}=await connect();const marker=await db.collection('migration').findOne({_id:'full-schema-v1'});
 if(!req.params.name.startsWith('snapshot_')||!Object.hasOwn(marker?.hashes||{},req.params.name))return res.status(404).json({error:'Instantánea no encontrada'});
 res.json({tipo:'instantanea_en_el_momento_de_importacion',rows:await db.collection(req.params.name).find({},{projection:{_id:0}}).limit(100).toArray()});
});
module.exports=router;
