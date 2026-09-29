const fs = require('fs');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { randomUUID } = require('crypto');
module.exports = async function downloadMedia(url, destination, redirects=0) {
  if (redirects > 5) throw new Error('Too many media redirects.');
  const parsed = new URL(url);
  if (!['http:','https:'].includes(parsed.protocol)) throw new Error('Unsupported media URL.');
  const response=await fetch(parsed,{signal:AbortSignal.timeout(90000),redirect:'manual'});
  if(response.status>=300 && response.status<400 && response.headers.get('location')) {
    await response.body?.cancel();
    return module.exports(new URL(response.headers.get('location'),parsed).href,destination,redirects+1);
  }
  if(!response.ok || !response.body) {await response.body?.cancel();throw new Error(`Media download failed: HTTP ${response.status}`);}
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  const temp=destination+'.'+randomUUID()+'.part';
  let bytes=0;
  try {
    await pipeline(Readable.fromWeb(response.body),new Transform({transform(chunk,enc,cb){bytes+=chunk.length;cb(bytes>250*1024*1024 ? new Error('Media exceeds 250 MB.') : null,chunk);}}),fs.createWriteStream(temp));
    fs.renameSync(temp,destination);
    return destination;
  } catch(e) {fs.rmSync(temp,{force:true});throw e;}
};
