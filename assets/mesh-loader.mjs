// Native fetch keeps the requests cacheable. A slow connection can retry a
// single piece without re-downloading the rest of the athlete or game.
export function unpackMesh(manifest,parts){
  if(parts.length!==manifest.parts.length||parts.some((p,i)=>p.byteLength!==manifest.parts[i][1]))
    throw new Error('球员模型分片不完整');
  const size=manifest.fields.reduce((sum,[,width,length])=>sum+width*length,0);
  if(size!==parts.reduce((sum,p)=>sum+p.byteLength,0))throw new Error('球员模型长度不符');
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const part of parts){bytes.set(new Uint8Array(part),offset);offset+=part.byteLength;}
  const model={bones:manifest.bones};
  offset=0;
  for(const [key,width,length] of manifest.fields){
    const array=width===4?new Float32Array(length):new Uint16Array(length);
    const out=new Uint8Array(array.buffer);
    for(let j=0;j<width;j++)for(let i=0;i<length;i++)out[i*width+j]=bytes[offset++];
    model[key]=array;
  }
  return model;
}

async function fetchPart(url,length,signal){
  const response=await fetch(url,{signal});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const buffer=await response.arrayBuffer();
  const bytes=new Uint8Array(buffer);
  const raw=bytes[0]===31&&bytes[1]===139
    ?await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    :buffer;
  if(raw.byteLength!==length)throw new Error('分片长度不符');
  return raw;
}

export async function loadMesh(manifest,{read=fetchPart,timeout=24000,onRetry=()=>{},onProgress=()=>{}}={}){
  const parts=new Array(manifest.parts.length),base=new URL('./court-mesh/',import.meta.url);
  let next=0,done=0,failed=false;
  async function worker(){
    while(!failed&&next<manifest.parts.length){
      const index=next++;
      const [name,size]=manifest.parts[index];
      for(let attempt=0;attempt<3;attempt++){
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),timeout);
        try{
          const url=new URL(name,base);
          if(attempt)url.searchParams.set('retry',String(attempt));
          parts[index]=await read(url,size,controller.signal);
          break;
        }catch(error){
          // A loss of connectivity can stall several transfers at once.
          // Give those parts another chance while keeping the completed ones.
          if(failed||attempt===2||(attempt===1&&!controller.signal.aborted)){
            failed=true;throw error;
          }
          onRetry(done,parts.length);
        }finally{clearTimeout(timer);}
      }
      if(!failed)onProgress(++done,parts.length);
    }
  }
  await Promise.all(Array.from({length:4},worker));
  return unpackMesh(manifest,parts);
}
