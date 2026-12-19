import {movementSettings,MOVEMENT_PRESETS} from './player-movement.mjs';
const labels={acceleration:['启动响应','向目标速度加速'],braking:['急停制动','松开方向后的停步'],turn:['转身响应','反向蹬地与变向'],assistance:['辅助追球速度','只影响自动追球和回位']};
export function createMovementPanel(onChange){
 let settings=movementSettings();
 const panels=Array.from(document.querySelectorAll('[data-movement-settings]'));
 const sync=()=>{
  for(const panel of panels)for(const [key,value] of Object.entries(settings)){
   const input=panel.querySelector(`[data-movement="${key}"]`);
   input.value=Math.round(value*100);input.nextElementSibling.value=input.value+'%';
  }
 };
 for(const panel of panels){
  panel.innerHTML=`<details class="movement-details"><summary>步伐与辅助细调</summary><p>移动速度保持原设置，这里独立调整响应。</p><div class="movement-presets"><button type="button" data-keep-dialog data-movement-preset="balanced">均衡</button><button type="button" data-keep-dialog data-movement-preset="measured">从容</button><button type="button" data-keep-dialog data-movement-preset="quick">敏捷</button></div>${Object.entries(labels).map(([key,[label,hint]])=>`<label class="movement-setting"><span>${label}<small>${hint}</small></span><input data-movement="${key}" aria-label="${label}" type="range" min="40" max="160" step="1"><output></output></label>`).join('')}<small>爆发槽影响额外冲刺力量，普通跑位始终可用。</small></details>`;
  panel.addEventListener('input',e=>{const key=e.target.dataset.movement;if(!Object.hasOwn(labels,key))return;settings=movementSettings({...settings,[key]:e.target.valueAsNumber/100});sync();onChange({...settings});});
  for(const button of panel.querySelectorAll('[data-movement-preset]'))button.onclick=()=>{
   settings=movementSettings(MOVEMENT_PRESETS[button.dataset.movementPreset]);sync();onChange({...settings});
  };
 }
 sync();
 return {write:value=>{settings=movementSettings(value);sync();},read:()=>({...settings})};
}
