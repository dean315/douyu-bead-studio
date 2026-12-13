// Separate display layer: hovering never changes the artwork, draft or history.
export function createRecolorPreview(paper){
 const overlay=document.createElement('canvas');overlay.className='recolor-preview';overlay.hidden=true;overlay.setAttribute('aria-hidden','true');paper.append(overlay);
 return {hide(){overlay.hidden=true;overlay.dataset.count='0';},show(source,target,project,canvas,size){
  if(source<0||source===target){this.hide();return 0;}
  overlay.hidden=false;overlay.style.width=project.width*size+'px';overlay.style.height=project.height*size+'px';
  if(overlay.width!==canvas.width)overlay.width=canvas.width;if(overlay.height!==canvas.height)overlay.height=canvas.height;
  const ctx=overlay.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,overlay.width,overlay.height);ctx.setTransform(overlay.width/(project.width*size),0,0,overlay.height/(project.height*size),0,0);
  ctx.fillStyle='#f0c84b44';ctx.strokeStyle='#17656a';ctx.lineWidth=Math.min(1.5,size*.2);let count=0;
  for(let i=0;i<project.cells.length;i++)if(project.cells[i]===source){const x=(i%project.width)*size,y=Math.floor(i/project.width)*size;ctx.fillRect(x,y,size,size);ctx.strokeRect(x+.5,y+.5,size-1,size-1);count++;}
  overlay.dataset.count=String(count);return count;
 }};
}
