// Visual cell feedback lives above the artwork and never changes bead data.
export function createCanvasFocus(paper,viewport,footer){
 const layer=document.createElement('div');layer.className='canvas-focus';layer.setAttribute('aria-hidden','true');layer.hidden=true;
 layer.innerHTML='<div class="focus-column"></div><div class="focus-row"></div><div class="focus-cell"></div><span class="focus-column-number"></span><span class="focus-row-number"></span><div class="focus-coordinate-card"><strong></strong><span></span></div>';
 paper.append(layer);const column=layer.querySelector('.focus-column'),row=layer.querySelector('.focus-row'),cell=layer.querySelector('.focus-cell'),columnNumber=layer.querySelector('.focus-column-number'),rowNumber=layer.querySelector('.focus-row-number'),card=layer.querySelector('.focus-coordinate-card');
 return {
  show(point,size,project,palette){if(!point||point.x<0||point.y<0||point.x>=project.width||point.y>=project.height){this.hide();return;}const left=point.x*size,top=point.y*size,w=project.width*size,h=project.height*size;layer.hidden=false;layer.style.width=w+'px';layer.style.height=h+'px';column.style.cssText=`left:${left}px;width:${size}px;height:${h}px`;row.style.cssText=`top:${top}px;height:${size}px;width:${w}px`;cell.style.cssText=`left:${left}px;top:${top}px;width:${size}px;height:${size}px`;columnNumber.textContent=point.x+1;columnNumber.style.left=(left+size/2)+'px';rowNumber.textContent=point.y+1;rowNumber.style.top=(top+size/2)+'px';const code=project.cells[point.y*project.width+point.x],label=code>=0?palette[code].code:'空白';footer.textContent=`第 ${point.y+1} 行 · 第 ${point.x+1} 列 · ${label}`;card.querySelector('strong').textContent=`第 ${point.y+1} 行 · 第 ${point.x+1} 列`;card.querySelector('span').textContent=code>=0?`此格色号：${label}`:'此格空白';card.style.left=Math.max(0,Math.min(left+size+10,w-154))+'px';card.style.top=(top+size+58<h?top+size+10:Math.max(0,top-58))+'px';card.hidden=size<8;},
  hide(){layer.hidden=true;footer.textContent='移到画布查看行列';},
  syncScroll(left,top){columnNumber.style.transform=`translate(-50%,${top}px)`;rowNumber.style.transform=`translate(${left}px,-50%)`;},
  center(point,size){viewport.scrollLeft=Math.max(0,(point.x+.5)*size+32-viewport.clientWidth/2);viewport.scrollTop=Math.max(0,(point.y+.5)*size+36-viewport.clientHeight/2);}
 };
}
