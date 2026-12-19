import manifest from './court-mesh/index.mjs';
import {loadMesh} from './mesh-loader.mjs?v=8.0.2';

const report=(stage,percent)=>window.dispatchEvent(new CustomEvent('court-boot',{detail:{stage,percent}}));
async function obtainMesh(){
  if(typeof DecompressionStream!=='undefined'){
    try{
      return await loadMesh(manifest,{
        onRetry:(done,count)=>report('重新连接球员模型 '+done+' / '+count,7+Math.floor(11*done/count)),
        onProgress:(done,count)=>report(
        done===count?'连接比赛程序':'下载球员模型 '+done+' / '+count,7+Math.floor(11*done/count))});
    }catch(error){console.warn('球员分片下载失败，改用完整模型',error);}
  }
  // The query bypasses the static site's import map for the original file.
  report('下载完整球员模型',18);
  return import('./athlete-data.mjs?full=1');
}
export const {positions,normals,colors,uvs,skinIndex,skinWeight,indices0,indices1,indices2,indices3,indices4,bones}=await obtainMesh();
