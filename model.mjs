import {MARD_PALETTES} from './palettes.mjs';
import {basicPalette,hexToRgb,nearestPaletteColor} from './vendor/jett/palette.mjs';
export const PALETTE = [
['纸白','#FAF8EF'],['奶油','#F2E5C7'],['燕麦','#DCC49C'],['焦糖','#B48156'],['可可','#78523E'],['深棕','#48362D'],['墨黑','#292D2E'],['雾灰','#A4ABAB'],
['浅灰','#D8DDDA'],['石灰','#737E7A'],['浅粉','#F9D7D9'],['樱粉','#EDA9B8'],['玫粉','#D96F93'],['莓红','#AF4564'],['正红','#DA484B'],['酒红','#833847'],
['浅桃','#F7D4BC'],['杏橙','#F4AD7E'],['橘色','#E68245'],['砖红','#BA6148'],['浅黄','#F8EDAA'],['鹅黄','#F4D567'],['金黄','#DEB23C'],['芥末','#A88F42'],
['浅绿','#DCE5BF'],['嫩绿','#B5CE86'],['草绿','#83AC69'],['苔绿','#658454'],['森林','#405E4A'],['薄荷','#C5E5D7'],['青绿','#83BAA8'],['深青','#3D8078'],
['冰蓝','#D1E5ED'],['天蓝','#9ECBDC'],['湖蓝','#64A6C6'],['海蓝','#447FA8'],['靛蓝','#3D5D83'],['藏蓝','#303F5C'],['浅紫','#E5DCF1'],['薰衣草','#C7B5DF'],
['紫色','#9D83BC'],['深紫','#71538C'],['藕粉','#D5B7BE'],['豆沙','#B4878F'],['灰蓝','#A4B7C6'],['灰绿','#AFBCA6'],['暖灰','#BDB3A5'],['米白','#EAE7DD']
].map(([name,hex],i)=>({name,hex,code:`D${String(i+1).padStart(2,'0')}`}));
const legacyToMard=PALETTE.map(color=>basicPalette.indexOf(nearestPaletteColor(hexToRgb(color.hex),basicPalette)));
export function validateProject(p) {
 const paletteId=p?.paletteId ?? 'douyu-generic-48';
 const colors=paletteId==='douyu-generic-48'?PALETTE:MARD_PALETTES[paletteId];
 if(!p || !colors || p.format!=='douyu-v1' || !Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<8||p.width>256||p.height<8||p.height>256||!Array.isArray(p.cells)||p.cells.length!==p.width*p.height||p.cells.some(c=>!Number.isInteger(c)||c < -1||c>=colors.length)) throw Error('文件不是有效的猫猫的豆豆站图纸（8–256 格，需包含有效色盘编号）。');
 const legacy=paletteId==='douyu-generic-48';
 return {format:'douyu-v1',paletteId:legacy?'mard-221-v1':paletteId,name:String(p.name||'未命名作品').slice(0,60),width:p.width,height:p.height,cells:p.cells.map(c=>legacy&&c>=0?legacyToMard[c]:c)};
}
export function projectPalette(p){return MARD_PALETTES[p.paletteId] ?? PALETTE;}
export function stats(cells){const counts=new Map();for(const c of cells)if(c>=0)counts.set(c,(counts.get(c)||0)+1);return [...counts].sort((a,b)=>b[1]-a[1]);}
export function flood(cells,width,height,x,y,color){const original=cells[y*width+x];if(original===color)return;const stack=[y*width+x];cells[y*width+x]=color;while(stack.length){const i=stack.pop(),cx=i%width,cy=Math.floor(i/width);for(const n of [cx>0?i-1:-1,cx<width-1?i+1:-1,cy>0?i-width:-1,cy<height-1?i+width:-1])if(n>=0&&cells[n]===original){cells[n]=color;stack.push(n);}}}
export function line(x0,y0,x1,y1,visit){let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,e=dx+dy;while(true){visit(x0,y0);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx;}if(e2<=dx){e+=dx;y0+=sy;}}}
const rgb=hex=>hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
const colors=PALETTE.map(p=>rgb(p.hex));
export function nearest(r,g,b,indices=PALETTE.map((_,i)=>i)){let best=indices[0],distance=Infinity;for(const i of indices){const c=colors[i],d=2*(r-c[0])**2+4*(g-c[1])**2+3*(b-c[2])**2;if(d<distance){distance=d;best=i;}}return best;}
export function quantize(data,maxColors,removeWhite=false){const cells=[];for(let i=0;i<data.length;i+=4){cells.push(data[i+3]<96||(removeWhite&&data[i]>240&&data[i+1]>240&&data[i+2]>240)?-1:nearest(data[i],data[i+1],data[i+2]));}const selected=stats(cells).slice(0,maxColors).map(([c])=>c);if(selected.length)for(let i=0;i<cells.length;i++)if(cells[i]>=0)cells[i]=nearest(data[i*4],data[i*4+1],data[i*4+2],selected);return cells;}
export function sample(kind='cat'){const w=32,h=32,cells=Array(w*h).fill(-1);const put=(x,y,c)=>{if(x>=0&&x<w&&y>=0&&y<h)cells[y*w+x]=c;};const rect=(x,y,a,b,c)=>{for(let yy=y;yy<y+b;yy++)for(let xx=x;xx<x+a;xx++)put(xx,yy,c);};
 if(kind==='cat'){
  for(let y=5;y<27;y++)for(let x=5;x<27;x++){const ear=(y<12&&((x>=6&&x<=12&&x-6<=y-5)||(x>=19&&x<=25&&25-x<=y-5)));const face=y>=11&&((x-15.5)/10.8)**2+((y-17)/10)**2<1; if(ear||face)put(x,y,4);}
  for(let y=10;y<25;y++)for(let x=7;x<25;x++)if(((x-15.5)/9.1)**2+((y-17)/8.3)**2<1)put(x,y,1);
  rect(8,8,2,5,11);rect(22,8,2,5,11);rect(11,15,2,3,6);rect(20,15,2,3,6);rect(9,19,3,2,11);rect(21,19,3,2,11);rect(15,18,2,1,4);put(15,19,4);put(14,20,4);put(16,20,4);rect(12,26,8,2,2);rect(14,27,4,2,2);
 } else if(kind==='flower') {rect(15,14,2,14,27);for(let i=0;i<6;i++){rect(9+i,19+i,2,2,26);rect(17+i,23-i,2,2,26);}for(let y=4;y<17;y++)for(let x=8;x<24;x++){if(y>=7||x<12||x>19)put(x,y,12);if(y>9&&x>10&&x<21)put(x,y,11);}rect(8,4,3,3,11);rect(21,4,3,3,11);
 }else {for(let y=6;y<27;y++)for(let x=4;x<28;x++){const a=(x-10)**2+(y-11)**2<39,b=(x-21)**2+(y-11)**2<39,c=y>=11&&y<=27-Math.abs(x-15.5)*1.15;if(a||b||c)put(x,y,12);}rect(8,8,3,2,10);rect(7,10,2,3,10);}
 return validateProject({format:'douyu-v1',paletteId:'douyu-generic-48',name:kind==='cat'?'奶油小猫':kind==='flower'?'一朵郁金香':'像素爱心',width:w,height:h,cells});}
