import {contrastingText} from './palettes.mjs';
export function renderEditor(canvas,project,palette,size,{beads,grid,codes},deviceRatio=globalThis.devicePixelRatio||1){
 const width=project.width*size,height=project.height*size;
 // Sharpen small cells on high-DPI displays, with bounded memory for large zooms.
 const ratio=Math.min(2,deviceRatio,8192/width,8192/height,Math.sqrt(16000000/(width*height)));
 canvas.style.width=width+'px';canvas.style.height=height+'px';canvas.width=Math.max(1,Math.floor(width*ratio));canvas.height=Math.max(1,Math.floor(height*ratio));
 const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);ctx.fillStyle='#fffefb';ctx.fillRect(0,0,width,height);
 const showCodes=codes&&size>=18;
 for(let y=0;y<project.height;y++)for(let x=0;x<project.width;x++){
  const i=project.cells[y*project.width+x],cx=(x+.5)*size,cy=(y+.5)*size;
  if(i<0){if(beads&&size>=8){ctx.fillStyle='#a9b999';ctx.beginPath();ctx.arc(cx,cy,Math.min(1.15,size*.07),0,Math.PI*2);ctx.fill();}continue;}
  const hex=palette[i].hex;ctx.fillStyle=hex;
  if(beads){ctx.beginPath();ctx.arc(cx,cy,size*.41,0,Math.PI*2);ctx.fill();if(size>=8){ctx.strokeStyle='#334b302b';ctx.lineWidth=.7;ctx.stroke();}if(!showCodes){ctx.fillStyle='#fffefb';ctx.beginPath();ctx.arc(cx,cy,size*.13,0,Math.PI*2);ctx.fill();}}
  else ctx.fillRect(x*size,y*size,size,size);
  if(showCodes){ctx.fillStyle=contrastingText(hex);ctx.font=`600 ${Math.max(8,size*.3)}px "DM Sans",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(palette[i].code,cx,cy);}
 }
 if(grid){
  for(const axis of ['x','y']){const count=axis==='x'?project.width:project.height;for(let n=0;n<=count;n++){const major=n%10===0,medium=n%5===0;ctx.strokeStyle=major?'#607855':medium?'#93a583':size>=8?'#c7d1bd':'#c7d1bd70';ctx.lineWidth=major?(size>=8?1.4:.75):medium?(size>=8?1:.6):.5;const p=n*size;ctx.beginPath();if(axis==='x'){ctx.moveTo(p,0);ctx.lineTo(p,height);}else{ctx.moveTo(0,p);ctx.lineTo(width,p);}ctx.stroke();}}
 }
}
export function renderRuler(element,count,size,vertical=false){
 const step=size>=18?1:size>=8?5:10;const numbers=[1,...Array.from({length:Math.floor(count/step)},(_,i)=>(i+1)*step),count];
 element.innerHTML=[...new Set(numbers)].sort((a,b)=>a-b).map(n=>`<span style="position:absolute;${vertical?'top':'left'}:${(n-.5)*size}px;transform:${vertical?'translateY(-50%)':'translateX(-50%)'}">${n}</span>`).join('');
}
