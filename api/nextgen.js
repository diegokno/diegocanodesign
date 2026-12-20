const {createDecipheriv,createHmac,timingSafeEqual}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
let pieces;
function readParts(){
 if(pieces)return pieces;
 const file=readFileSync(join(process.cwd(),'NextGen','scene.dat')), parts=[];
 for(let p=0;p<file.length;){
  const size=file.readUInt32LE(p);p+=4;
  parts.push(file.subarray(p,p+size));p+=size;
 }
 return pieces=parts;
}
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 const reject=code=>{res.statusCode=code;res.end()};
 if(req.method!=='POST')return reject(405);
 const origin=req.headers.origin;
 const allowed=['https://www.diegocanodesign.com','https://diegocanodesign.com'];
 if(!process.env.VERCEL && process.env.NG_LOCAL==='1')allowed.push('http://127.0.0.1:8187');
 if(!allowed.includes(origin)||new URL(origin).host!==req.headers.host||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))return reject(403);
 const key=Buffer.from((process.env.NEXTGEN_MODEL_KEY||'').trim(),'base64');
 if(key.length!==32)return reject(503);
 const stamp=Date.now(),sign=t=>createHmac('sha256',key).update('view:'+t+':'+origin+':'+req.headers['user-agent']).digest('hex');
 const part=req.headers['x-scene-part'];
 if(part==='start'){
  const until=stamp+180000;
  res.setHeader('Content-Type','application/json');
  return res.end(JSON.stringify({count:readParts().length,pass:until+'.'+sign(until)}));
 }
 const [exp,sig]=(req.headers['x-scene-pass']||'').split('.');
 if(!/^\d{13}$/.test(exp)||Number(exp)<stamp||!/^[0-9a-f]{64}$/.test(sig)||!timingSafeEqual(Buffer.from(sig),Buffer.from(sign(exp))))return reject(403);
 if(!/^\d{1,2}$/.test(part)||!readParts()[part])return reject(404);
 const item=pieces[part];
 const dec=createDecipheriv('aes-256-gcm',key,item.subarray(0,12));
 dec.setAAD(Buffer.from('ng1-'+part));
 dec.setAuthTag(item.subarray(12,28));
 const result=Buffer.concat([dec.update(item.subarray(28)),dec.final()]);
 res.setHeader('Content-Type','application/octet-stream');
 res.end(result);
};
