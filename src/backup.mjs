/* Versioned portable backups. SHA-256 detects corruption, not malicious tampering.
   No data is sent to a service. A backup is only off-device once the user stores it there. */
import {validateImport,VERSION} from './core.mjs';
export const BACKUP_KIND='vastbound-full-backup';
export const BACKUP_VERSION=1;
const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
const K=[
 0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
 0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
 0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
 0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
 0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
];
// Small dependency-free implementation for file:// and restricted browser origins
// where WebCrypto may be unavailable; validated against published SHA-256 vectors.
export function sha256(text){
 const bytes=new TextEncoder().encode(text);
 const n=bytes.length,blocks=Math.ceil((n+9)/64),padded=new Uint8Array(blocks*64);
 padded.set(bytes);padded[n]=0x80;
 const bits=BigInt(n)*8n;
 for(let i=0;i<8;i++)padded[padded.length-1-i]=Number((bits>>BigInt(i*8))&255n);
 const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const w=new Uint32Array(64);
 for(let offset=0;offset<padded.length;offset+=64){
  for(let j=0;j<16;j++){const b=offset+j*4;w[j]=((padded[b]<<24)|(padded[b+1]<<16)|(padded[b+2]<<8)|padded[b+3])>>>0;}
  for(let j=16;j<64;j++){
   const s0=rotr(w[j-15],7)^rotr(w[j-15],18)^(w[j-15]>>>3);
   const s1=rotr(w[j-2],17)^rotr(w[j-2],19)^(w[j-2]>>>10);
   w[j]=(w[j-16]+s0+w[j-7]+s1)>>>0;
  }
  let [a,b,c,d,e,f,g,hh]=h;
  for(let j=0;j<64;j++){
   const s1=rotr(e,6)^rotr(e,11)^rotr(e,25);
   const ch=(e&f)^(~e&g);
   const t1=(hh+s1+ch+K[j]+w[j])>>>0;
   const s0=rotr(a,2)^rotr(a,13)^rotr(a,22);
   const maj=(a&b)^(a&c)^(b&c);
   const t2=(s0+maj)>>>0;
   hh=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
  }
  [a,b,c,d,e,f,g,hh].forEach((v,j)=>{h[j]=(h[j]+v)>>>0;});
 }
 return h.map(x=>x.toString(16).padStart(8,'0')).join('');
}
// Reject a purported full backup if normalization would silently discard any
// field or alter a value. Old plain JSON remains importable through legacy mode.
function equalValues(a,b){
 const stack=[[a,b]];
 while(stack.length){
  const [left,right]=stack.pop();
  if(Object.is(left,right))continue;
  if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
  const lkeys=Object.keys(left),rkeys=Object.keys(right);
  if(lkeys.length!==rkeys.length)return false;
  for(const key of lkeys){if(!Object.hasOwn(right,key))return false;stack.push([left[key],right[key]]);}
 }
 return true;
}
function clean(state){
 const normalized=validateImport(state,{preserveDemo:true});
 if(!equalValues(state,normalized))throw new Error('This backup contains unsupported or out-of-range fields that would be changed on restore. No data was discarded.');
 return normalized;
}
function dateStamp(d){const time=new Date(d);if(!Number.isFinite(time.getTime()))throw new Error('Invalid backup creation date.');return time.toISOString();}
export function createBackupPackage(state,createdAt=new Date()){
 const payload=clean(state);
 // Check the exact JSON that the user will restore, not a separately generated summary.
 const digest=sha256(JSON.stringify(payload));
 return {kind:BACKUP_KIND,version:BACKUP_VERSION,createdAt:dateStamp(createdAt),integrity:{algorithm:'SHA-256',digest},
  summary:{titles:payload.items.length,events:payload.events.length,sessions:payload.events.filter(e=>e.action==='session').length},payload};
}
export function parseBackupPackage(input){
 const obj=typeof input==='string'?JSON.parse(input):input;
 if(!obj||typeof obj!=='object'||Array.isArray(obj))throw new Error('Not a supported backup file.');
 if(obj.kind===BACKUP_KIND){
  if(obj.version!==BACKUP_VERSION||obj.integrity?.algorithm!=='SHA-256'||!(/^[a-f0-9]{64}$/i.test(obj.integrity?.digest??''))||!obj.payload)
   throw new Error('Unsupported or malformed Vastbound backup.');
  const computed=sha256(JSON.stringify(obj.payload));
  if(computed!==obj.integrity.digest.toLowerCase())throw new Error('Backup integrity check failed. The file may be damaged or altered. No data was changed.');
  const state=clean(obj.payload);
  // A valid checksum must not conceal a normalization that silently discards records.
  if(obj.summary?.titles!==state.items.length||obj.summary?.events!==state.events.length||obj.summary?.sessions!==state.events.filter(e=>e.action==='session').length)
   throw new Error('Backup record counts do not match. No data was changed.');
  return {state,format:'verified',verified:true,createdAt:dateStamp(obj.createdAt)};
 }
 if(obj.kind)throw new Error('Unrecognized backup format. No data was changed.');
 // Early Universe Lab and Vastbound JSON exports were plain state objects.
 return {state:validateImport(obj,{preserveDemo:true}),format:'legacy',verified:false,createdAt:null};
}
