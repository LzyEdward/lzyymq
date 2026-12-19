import {COURT,clamp} from './physics.mjs';
import {singlesServiceLane} from './competition.mjs';
export const SERVE_PLACEMENTS=Object.freeze({t:'T 点内角',body:'中路发球',wide:'外角发球'});
export const SERVE_STYLES=Object.freeze({low:'贴网短发',high:'高远发球',flick:'偷发后场'});
export function serveSettings(value={}){
 return {style:Object.hasOwn(SERVE_STYLES,value?.style)?value.style:'low',
  placement:Object.hasOwn(SERVE_PLACEMENTS,value?.placement)?value.placement:'body'};
}
export function playerServe({score=0,lane=singlesServiceLane(score),style='low',placement='body',aim=0}={}){
 const settings=serveSettings({style,placement}),side=-Math.sign(lane||1);
 const deep=settings.style!=='low';
 const width=settings.placement==='wide'?2.13:settings.placement==='t'?.34:1.12;
 const x=side*clamp(width+clamp(aim,-1,1)*side*.38,.18,COURT.halfWidth-.18);
 return {target:{x,z:deep?settings.style==='flick'?-5.98:-5.85:-(COURT.shortServiceLine+.25)},
  up:settings.style==='flick'?6.5:settings.style==='high'?9.7:3.65,
  style:settings.style,placement:settings.placement};
}

export function netContactDescription({kind,position,quality,balance=1,timed=false}){
 if(!['net','netcross','push','netkill','lift'].includes(kind)||position.z>2.5)return null;
 if(kind==='netkill')return {label:'抢高点扑压',spin:0,tip:'击球后制动，准备对手挡网。'};
 if(kind==='push')return {label:'抢点推身后',spin:0,tip:'留意对手反抽，向中场回动。'};
 if(kind==='lift')return {label:position.y<1?'低点挑高解围':'挑后场争取回位',spin:0,tip:'打深后回位，准备接杀。'};
 const clean=position.z<1.45&&position.y>1.15&&quality>.78&&balance>.7;
 return {label:kind==='netcross'?'收腕勾对角':clean?'贴网搓球':'借力挡网',
  spin:clean?(kind==='netcross'?1.5:1)+(timed?.5:0):.35,
  tip:clean?'保持拍头在前，准备封扑冒高回球。':'这拍留了过网余量，注意对手抢扑。'};
}
