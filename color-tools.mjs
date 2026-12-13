import {cleanupColors,adjustColors,DEFAULT_ADJUSTMENTS,ADJUSTMENT_FIELDS} from './color-edit.mjs';
import {renderEditor} from './canvas-render.mjs';

// Live side-panel editing. Each uninterrupted adjustment session has one source
// snapshot and one history entry; unrelated edits seal it before changing data.
export function createColorPanel({root,getProject,getPalette,onPreview,onCommit}){
 const panel=root.querySelector('#color-adjustment-panel');
 panel.innerHTML=`<div class="mobile-color-preview"><span>当前图纸 · 实时更新</span><canvas id="color-panel-preview" aria-label="实时配色图纸预览"></canvas></div><section class="color-adjustment-section"><h3>颜色调整</h3><p class="color-panel-note">拖动直接更新画布，可用撤销恢复。</p>${ADJUSTMENT_FIELDS.map(([key,label,min,max,unit])=>`<label class="color-range" for="adjust-${key}"><span>${label}<output id="adjust-${key}-value">0${unit}</output></span><input id="adjust-${key}" type="range" min="${min}" max="${max}" step="${key==='hue'?5:1}" value="0"></label>`).join('')}<button type="button" class="button" id="color-reset" disabled>重置调整</button></section><section class="color-cleanup-section"><h3>颜色整理</h3><label class="color-range" for="cleanup-strength"><span>整理强度<output id="cleanup-strength-value">2</output></span><input id="cleanup-strength" type="range" min="1" max="4" step="1" value="2"></label><p class="color-panel-note">合并相近色，减少碎色。1 档保留更多层次，4 档整理更强。</p><button type="button" class="button" id="color-cleanup-apply">整理相近颜色</button></section><p id="color-panel-status" class="color-panel-status" role="status" aria-live="polite">选择上方滑块调整配色。</p><p class="color-panel-note">调整结果匹配当前 MARD 色卡，空白格保持不变；备料以实物色卡色号为准。</p>`;
 const $=s=>root.querySelector(s),settings={...DEFAULT_ADJUSTMENTS};let session=null,frame=0,applying=false;
 function controls(){
  const occupied=getProject().cells.some(c=>c>=0);
  for(const [key,,,,unit] of ADJUSTMENT_FIELDS){$('#adjust-'+key).value=settings[key];$('#adjust-'+key+'-value').value=settings[key]+unit;$('#adjust-'+key).disabled=!occupied;}
  $('#color-reset').disabled=!Object.values(settings).some(v=>v!==0);$('#color-cleanup-apply').disabled=!occupied;$('#cleanup-strength').disabled=!occupied;
 }
 function miniature(){
  if(!panel.hidden&&matchMedia('(max-width:720px)').matches&&panel.getClientRects().length){const p=getProject();renderEditor($('#color-panel-preview'),p,getPalette(),160/Math.max(p.width,p.height),{beads:false,grid:false,codes:false});}
 }
 function abandon(){cancelAnimationFrame(frame);frame=0;session=null;Object.assign(settings,DEFAULT_ADJUSTMENTS);controls();}
 function flush(){
  cancelAnimationFrame(frame);frame=0;if(!session)return;
  const p=getProject();
  if(p.cells!==session.lastCells||p.paletteId!==session.paletteId){abandon();return;}
  const result=adjustColors(session.baseCells,getPalette(),settings);
  if(result.cells.some((c,i)=>c!==p.cells[i])){
   const start=!session.recorded;session.recorded=true;session.lastCells=result.cells;applying=true;
   try{onPreview(result.cells,start);}finally{applying=false;}
  }
  $('#color-panel-status').textContent=result.changed?`已实时调整 ${result.changed.toLocaleString()} 颗豆粒 · ${result.beforeColors} 色 → ${result.afterColors} 色`:'当前参数未改变拼豆色号。';
  controls();miniature();
 }
 function finish(){if(applying)return;flush();abandon();$('#color-panel-status').textContent='拖动滑块直接调整画布，可撤销。';}
 function sync(){
  if(!applying&&session&&(getProject().cells!==session.lastCells||getProject().paletteId!==session.paletteId))abandon();
  controls();miniature();
 }
 for(const [key,,,,unit] of ADJUSTMENT_FIELDS)$('#adjust-'+key).oninput=e=>{
  if(!session){const p=getProject();session={baseCells:p.cells.slice(),lastCells:p.cells,paletteId:p.paletteId,recorded:false};}
  settings[key]=Number(e.target.value);$('#adjust-'+key+'-value').value=settings[key]+unit;
  cancelAnimationFrame(frame);frame=requestAnimationFrame(flush);
 };
 $('#color-reset').onclick=()=>{if(!session)return;Object.assign(settings,DEFAULT_ADJUSTMENTS);flush();controls();$('#color-panel-status').textContent='已恢复本次调整前的配色。';};
 $('#cleanup-strength').oninput=e=>{$('#cleanup-strength-value').value=e.target.value;};
 $('#color-cleanup-apply').onclick=()=>{
  finish();const result=cleanupColors(getProject().cells,getPalette(),Number($('#cleanup-strength').value));
  if(result.changed)onCommit(result.cells);
  $('#color-panel-status').textContent=result.changed?`已整理 ${result.changed.toLocaleString()} 颗豆粒 · ${result.beforeColors} 色 → ${result.afterColors} 色`:'当前图纸没有需要整理的相近颜色。';
  sync();
 };
 for(const button of root.querySelectorAll('[data-color-panel]'))button.onclick=()=>{
  const adjustments=button.dataset.colorPanel==='adjustments';$('#color-palette-tools').hidden=adjustments;panel.hidden=!adjustments;
  for(const b of root.querySelectorAll('[data-color-panel]')){const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}sync();
 };
 sync();return {finish,sync,flush};
}
