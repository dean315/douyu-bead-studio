// Keep browser zoom gestures local to the editor viewport.
export function createCanvasZoom({viewport,canvas,getSize,setSize,onTouchStart,onTouchEnd,onGestureStart,onReset}){
 const touches=new Map();let pinching=false,lastDistance=0,lastCenter=null,safariGesture=false,safariScale=1;
 const stop=e=>{if(e.cancelable)e.preventDefault();e.stopPropagation();};
 function center(point){const r=viewport.getBoundingClientRect();return point&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom?point:{x:r.left+r.width/2,y:r.top+r.height/2};}
 function scaleBy(factor,point){const at=center(point),before=canvas.getBoundingClientRect(),oldSize=getSize();const size=Math.min(48,Math.max(2,Math.round(oldSize*factor*100)/100));if(size===oldSize)return;const world={x:(at.x-before.left)/oldSize,y:(at.y-before.top)/oldSize};setSize(size);const after=canvas.getBoundingClientRect();viewport.scrollLeft+=after.left+world.x*size-at.x;viewport.scrollTop+=after.top+world.y*size-at.y;}
 function pair(){const [a,b]=[...touches.values()];return {distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};}
 viewport.addEventListener('wheel',e=>{stop(e);if(safariGesture)return;const units=e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1,delta=(e.deltaY||e.deltaX)*units;if(delta)scaleBy(Math.exp(-Math.max(-160,Math.min(160,delta))*.0025),{x:e.clientX,y:e.clientY});},{passive:false});
 viewport.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===1&&!pinching){onTouchStart?.();return;}if(touches.size>=2){if(!pinching){pinching=true;onGestureStart?.();}const p=pair();lastDistance=p.distance;lastCenter=p.center;for(const id of touches.keys())try{viewport.setPointerCapture(id);}catch{}stop(e);}},{capture:true,passive:false});
 viewport.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||!touches.has(e.pointerId))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!pinching)return;stop(e);if(touches.size<2)return;const p=pair();scaleBy(p.distance/lastDistance,lastCenter);viewport.scrollLeft+=lastCenter.x-p.center.x;viewport.scrollTop+=lastCenter.y-p.center.y;lastDistance=p.distance;lastCenter=p.center;},{capture:true,passive:false});
 function endTouch(e){if(e.pointerType!=='touch'||!touches.has(e.pointerId))return;touches.delete(e.pointerId);if(pinching)stop(e);if(touches.size>=2){const p=pair();lastDistance=p.distance;lastCenter=p.center;}if(!touches.size){pinching=false;lastCenter=null;lastDistance=0;onTouchEnd?.();}}
 viewport.addEventListener('pointerup',endTouch,{capture:true,passive:false});viewport.addEventListener('pointercancel',endTouch,{capture:true,passive:false});
 viewport.addEventListener('gesturestart',e=>{stop(e);safariGesture=true;safariScale=1;},{passive:false});
 viewport.addEventListener('gesturechange',e=>{stop(e);if(pinching)return;const scale=Number(e.scale);if(scale>0){scaleBy(scale/safariScale,{x:e.clientX,y:e.clientY});safariScale=scale;}},{passive:false});
 viewport.addEventListener('gestureend',e=>{stop(e);safariGesture=false;safariScale=1;},{passive:false});
 viewport.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!['+','=','-','0'].includes(e.key))return;stop(e);if(e.key==='0')onReset?.();else scaleBy(e.key==='-'?.8:1.25);});
 return {scaleBy};
}
