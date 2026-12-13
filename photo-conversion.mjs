// Photo-specific refinement of the pinned Jett converter; the original remains available.
// Oklab equations: Björn Ottosson, https://bottosson.github.io/posts/oklab/
import {imageDataToBeads} from './vendor/jett/conversion.mjs';
import {palette as defaultPalette} from './vendor/jett/palette.mjs';

const linear=Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
export function rgbToOklab(rgb){
 const [r,g,b]=rgb.map(v=>{const n=Math.max(0,Math.min(255,v)),i=Math.floor(n),t=n-i;return linear[i]*(1-t)+linear[Math.min(255,i+1)]*t;});
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
export function perceptualDistance(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;}
// Photo palette selection gives chromatic fidelity more weight so a similar
// lightness alone cannot as easily replace warm fur/skin with a gray-green bead.
export function photoDistance(a,b){const lightness=Math.abs(a[0]-b[0]);return lightness**2+1.8*((a[1]-b[1])**2+(a[2]-b[2])**2)+2*Math.max(0,lightness-.025)**2;}
const paletteCache=new WeakMap();
function paletteLabs(palette){if(!paletteCache.has(palette))paletteCache.set(palette,palette.map(p=>rgbToOklab(p.rgb)));return paletteCache.get(palette);}
function nearest(lab,indices,labs){let best=indices[0],error=Infinity;for(const i of indices){const d=photoDistance(lab,labs[i]);if(d<error){best=i;error=d;}}return {index:best,error};}

// Integrate every contributing pixel, including fractional coverage at cell boundaries.
// Alpha weights colors: invisible RGB cannot influence the image or fill blank cells.
export function samplePhotoAreas(data,sw,sh,width,height,background=null,tolerance=0){
 const result=new Array(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const x0=x*sw/width,x1=(x+1)*sw/width,y0=y*sh/height,y1=(y+1)*sh/height;
  let r=0,g=0,b=0,weight=0;
  for(let sy=Math.floor(y0);sy<Math.ceil(y1);sy++)for(let sx=Math.floor(x0);sx<Math.ceil(x1);sx++){
   const i=(Math.min(sh-1,sy)*sw+Math.min(sw-1,sx))*4,alpha=data[i+3];if(alpha<24)continue;
   if(background&&Math.hypot(data[i]-background[0],data[i+1]-background[1],data[i+2]-background[2])<=tolerance)continue;
   const w=(Math.min(x1,sx+1)-Math.max(x0,sx))*(Math.min(y1,sy+1)-Math.max(y0,sy))*alpha/255;
   weight+=w;r+=data[i]*w;g+=data[i+1]*w;b+=data[i+2]*w;

  }
  if(!weight){result[y*width+x]=null;continue;}
  const rgb=[r/weight,g/weight,b/weight],sample={rgb,coverage:weight/((x1-x0)*(y1-y0))};
  result[y*width+x]=sample;
 }
 return result;
}
// Adapted from Jett-Wu's MIT converter, Copyright (c) 2026 Jett-Wu.
// Same edge-bucket background estimate; full notice in vendor/jett/LICENSE.txt.
function backgroundColor(data,width,height){
 const buckets=new Map(),sample=(x,y)=>{const i=(y*width+x)*4;if(data[i+3]<24)return;const rgb=[data[i],data[i+1],data[i+2]],key=rgb.map(v=>Math.round(v/16)*16).join(','),b=buckets.get(key)??{count:0,sum:[0,0,0]};b.count++;rgb.forEach((v,k)=>b.sum[k]+=v);buckets.set(key,b);};
 for(let x=0;x<width;x+=Math.max(1,Math.floor(width/80))){sample(x,0);sample(x,height-1);}for(let y=0;y<height;y+=Math.max(1,Math.floor(height/80))){sample(0,y);sample(width-1,y);}
 const best=[...buckets.values()].sort((a,b)=>b.count-a.count)[0];return best?best.sum.map(v=>Math.round(v/best.count)):[255,255,255];
}
function objective(targets,weights,selected,labs){let error=0;for(let i=0;i<targets.length;i++)if(targets[i])error+=nearest(targets[i],selected,labs).error*weights[i];return error;}

// Greedy selection can strand a slot on a redundant shade. Test replacements
// against the whole histogram, then accept only a full-image objective improvement.
function rebalancePalette(rows,selected,protectedColors,targets,weights,labs,limit){
 const costs=rows.map(r=>labs.map(lab=>photoDistance(r.lab,lab)));
 let fullError=objective(targets,weights,selected,labs);
 for(let pass=0;pass<4;pass++){
  const choices=costs.map(row=>{
   let first=Infinity,second=Infinity,owner=-1;
   for(const color of selected){const d=row[color];if(d<first){second=first;first=d;owner=color;}else if(d<second)second=d;}
   return {first,second,owner};
  });
  let bestCost=choices.reduce((sum,c,i)=>sum+c.first*rows[i].weight,0),replacement=null;
  for(let candidate=0;candidate<labs.length;candidate++){
   if(selected.includes(candidate))continue;
   let cost=0;const penalties=new Float64Array(labs.length);
   for(let r=0;r<rows.length;r++){const c=choices[r],d=costs[r][candidate],base=Math.min(c.first,d),weight=rows[r].weight;cost+=base*weight;penalties[c.owner]+=(Math.min(c.second,d)-base)*weight;}
   if(selected.length<limit){if(cost<bestCost-1e-10){bestCost=cost;replacement={candidate,remove:-1};}}
   else for(const remove of selected)if(!protectedColors.has(remove)&&cost+penalties[remove]<bestCost-1e-10){bestCost=cost+penalties[remove];replacement={candidate,remove};}
  }
  if(!replacement)break;
  const next=replacement.remove<0?[...selected,replacement.candidate]:selected.map(c=>c===replacement.remove?replacement.candidate:c),nextError=objective(targets,weights,next,labs);
  if(nextError>=fullError-1e-10)break;
  selected=next;fullError=nextError;
 }
 return selected;
}

// Fit adjacent bead colors jointly. Signed source gradients preserve real boundaries,
// while weak color changes inside a region can share a bead color instead of flickering.
function refinePhotoRegions(cells,targets,selected,labs,width,height){
 const original=cells.slice(),candidates=new Array(cells.length),limits=new Float64Array(cells.length),protectedDetail=new Uint8Array(cells.length);
 const at=(x,y)=>x>=0&&x<width&&y>=0&&y<height?targets[y*width+x]:null;
 for(let i=0;i<cells.length;i++)if(cells[i]!==null){
  const ranked=selected.map(index=>({index,error:perceptualDistance(targets[i],labs[index])})).sort((a,b)=>a.error-b.error);
  limits[i]=ranked[0].error*1.3+.0003;
  candidates[i]=ranked.slice(0,4).filter(c=>c.error<=limits[i]).map(c=>c.index);
  // An exact physical-color match is evidence, even when its contrast is low.
  if(perceptualDistance(targets[i],labs[cells[i]])<1e-10)protectedDetail[i]=1;
  const x=i%width,y=Math.floor(i/width),center=targets[i];
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
   const a=at(x-dx,y-dy),b=at(x+dx,y+dy);if(!a||!b)continue;
   const da=perceptualDistance(center,a),db=perceptualDistance(center,b),contrast=Math.min(da,db);
   if(contrast<.000025)continue;
   const dot=center.reduce((sum,v,k)=>sum+(v-a[k])*(v-b[k]),0);
   if(dot<.7*Math.sqrt(da*db))continue;
   const along=[at(x-dy,y+dx),at(x+dy,y-dx)].filter(Boolean);
   if(along.length&&along.every(t=>perceptualDistance(center,t)<contrast*.25)){protectedDetail[i]=1;break;}
  }
 }
 const neighbors=i=>{const x=i%width,y=Math.floor(i/width),out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&x+dx>=0&&x+dx<width&&y+dy>=0&&y+dy<height){const n=i+dy*width+dx;if(cells[n]!==null)out.push(n);}return out;};
 for(let pass=0;pass<3;pass++){
  let changes=0;
  for(let parity=0;parity<2;parity++)for(let i=0;i<cells.length;i++){
   if(cells[i]===null||protectedDetail[i]||(i%width+Math.floor(i/width))%2!==parity)continue;
   const adjacent=neighbors(i);if(!adjacent.length)continue;
   const initial=cells[i],allowed=new Set([initial,...candidates[i],...adjacent.map(n=>cells[n])]);
   const pull=[0,0,0],agreement=new Map();let totalAgreement=0;
   for(const n of adjacent){const neighbor=labs[cells[n]];let contrast=0;
    for(let k=0;k<3;k++){const delta=targets[i][k]-targets[n][k];pull[k]+=neighbor[k]+delta;contrast+=delta*delta;}
    const weight=Math.exp(-contrast/.0008);totalAgreement+=weight;agreement.set(cells[n],(agreement.get(cells[n])??0)+weight);
   }
   const score=color=>{
    const lab=labs[color];let gradient=0;
    // The omitted constant is identical for all candidates at this cell.
    for(let k=0;k<3;k++)gradient+=lab[k]*lab[k]-2*lab[k]*pull[k]/adjacent.length;
    return perceptualDistance(targets[i],lab)+.55*gradient+.0009*(totalAgreement-(agreement.get(color)??0))/adjacent.length;
   };
   let best=initial,bestScore=score(initial);
   // Existing source-supported dark details may exceed this budget; keep them intact.
   if(perceptualDistance(targets[i],labs[initial])>limits[i])continue;
   for(const candidate of allowed){if(candidate===initial||perceptualDistance(targets[i],labs[candidate])>limits[i])continue;const cost=score(candidate);if(cost<bestScore-1e-12){best=candidate;bestScore=cost;}}
   if(best!==initial){cells[i]=best;changes++;}
  }
  if(!changes)break;
 }
 // Bound the total color-fidelity cost of this stage, including all three passes.
 // Revert the most expensive changes first rather than spending a budget in scan order.
 let beforeError=0,afterError=0;const changes=[];
 for(let i=0;i<cells.length;i++)if(cells[i]!==null){
  const before=perceptualDistance(targets[i],labs[original[i]]),after=perceptualDistance(targets[i],labs[cells[i]]);
  beforeError+=before;afterError+=after;
  if(after>before)changes.push({i,cost:after-before});
 }
 const budget=beforeError*1.01+1e-12;
 if(afterError>budget)for(const {i,cost} of changes.sort((a,b)=>b.cost-a.cost)){cells[i]=original[i];afterError-=cost;if(afterError<=budget)break;}
 return cells;
}

export function optimizedPhotoToBeads(data,sw,sh,options){
 const palette=options.palette??defaultPalette,width=Math.round(options.width),height=Math.round(options.height??sh/sw*width),limit=Math.min(palette.length,Math.max(2,Math.round(options.maxColors)));
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>256||height>256||sw<1||sh<1||data.length!==sw*sh*4||!palette.length||!Number.isFinite(limit))throw Error('Invalid photo conversion input');
 // Retain upstream background detection and shape occupancy, independently of RGB refinement.
 const original=imageDataToBeads(data,sw,sh,{...options,width,height,palette,generationStyle:'realistic',speckleReduction:0});
 const background=options.backgroundMode==='remove-white'?backgroundColor(data,sw,sh):null;
 const smallDetail=options.smallGridDetail===true&&Math.max(width,height)<=64;
 const samples=samplePhotoAreas(data,sw,sh,width,height,background,options.tolerance??32),labs=paletteLabs(palette),all=palette.map((_,i)=>i),indices=new Map(palette.map((p,i)=>[p.id,i]));
 const areaTargets=samples.map((s,i)=>s&&original.cells[i]!==null?rgbToOklab(s.rgb):null);
 const targets=areaTargets,weights=new Float64Array(targets.length),buckets=new Map();
 const detailSamples=new Map(),rawCounts=new Map(),rawCache=new Map();let rawTotal=0;
 if(smallDetail){
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x;if(!targets[i])continue;const records=[];
   for(let sy=0;sy<5;sy++)for(let sx=0;sx<5;sx++){
    const px=Math.min(sw-1,Math.floor((x+(sx+.5)/5)*sw/width)),py=Math.min(sh-1,Math.floor((y+(sy+.5)/5)*sh/height)),p=(py*sw+px)*4;if(data[p+3]<24)continue;
    const rgb=[data[p],data[p+1],data[p+2]];if(background&&Math.hypot(rgb[0]-background[0],rgb[1]-background[1],rgb[2]-background[2])<=(options.tolerance??32))continue;
    const key=rgb[0]*65536+rgb[1]*256+rgb[2];let match=rawCache.get(key);if(!match){const lab=rgbToOklab(rgb);match={lab,index:nearest(lab,all,labs).index};rawCache.set(key,match);}
    const w=(2.5-Math.abs(sx-2))*(2.5-Math.abs(sy-2))*data[p+3]/255;records.push({...match,w});rawTotal+=w;rawCounts.set(match.index,(rawCounts.get(match.index)??0)+w);
   }
   detailSamples.set(i,records);
  }
 }
 for(let i=0;i<targets.length;i++){
  const lab=targets[i];if(!lab)continue;
  const x=i%width,y=Math.floor(i/width);let contrast=0;
  for(const n of [x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1])if(n>=0&&targets[n])contrast=Math.max(contrast,Math.sqrt(perceptualDistance(lab,targets[n])));
  const weight=1+Math.min(2,contrast/.08)+(lab[0]<.3?.5:0);weights[i]=weight;
  const color=nearest(lab,all,labs).index,bucket=buckets.get(color)??{color,weight:0,sum:[0,0,0]};bucket.weight+=weight;for(let k=0;k<3;k++)bucket.sum[k]+=lab[k]*weight;buckets.set(color,bucket);
 }
 if(!buckets.size)return {width,height,cells:Array(width*height).fill(null),colorsUsed:0,totalBeads:0};
 const rows=[...buckets.values()].map(b=>({...b,lab:b.sum.map(v=>v/b.weight)}));
 // Greedy facility selection minimizes aggregate image error rather than color popularity.
 let selected=[],distances=rows.map(()=>Infinity);
 while(selected.length<limit){let best=-1,bestCost=Infinity;for(const color of all){if(selected.includes(color))continue;let cost=0;for(let r=0;r<rows.length;r++)cost+=rows[r].weight*Math.min(distances[r],photoDistance(rows[r].lab,labs[color]));if(cost<bestCost){bestCost=cost;best=color;}}
  if(best<0)break;const previous=distances.reduce((sum,d,r)=>sum+d*rows[r].weight,0);if(selected.length&&previous-bestCost<1e-12)break;
  selected.push(best);distances=rows.map((r,i)=>Math.min(distances[i],photoDistance(r.lab,labs[best])));
 }
 // Keep the original used colors as a second candidate, so refinement can fall back on them.
 const baseline=[...new Set(original.cells.filter(c=>c!==null).map(c=>indices.get(c)))];
 if(objective(targets,weights,baseline,labs)<objective(targets,weights,selected,labs))selected=baseline;
 const protectedColors=new Set(),rejectedColors=new Set();
 const paletteErrorBudget=objective(targets,weights,selected,labs)*1.08+1e-9;
 if(smallDetail&&rawTotal){
  const rows=[...rawCounts].filter(([,count])=>count>=Math.max(4,rawTotal*.0002));
  const dark=rows.filter(([i])=>labs[i][0]<.3).sort((a,b)=>labs[a[0]][0]-labs[b[0]][0]||b[1]-a[1])[0];
  const protect=i=>{
   if(protectedColors.has(i))return;
   if(!selected.includes(i)){
    if(selected.length<limit)selected.push(i);
    else{let replace=-1,cost=Infinity;for(const candidate of selected){if(protectedColors.has(candidate))continue;const next=selected.map(c=>c===candidate?i:c),error=objective(targets,weights,next,labs);if(error<cost){cost=error;replace=candidate;}}if(replace<0||cost>paletteErrorBudget){rejectedColors.add(i);return;}selected=selected.map(c=>c===replace?i:c);}
   }
   protectedColors.add(i);
  };
  if(dark)protect(dark[0]);
  while(protectedColors.size<Math.min(3,Math.ceil(limit*.1))){
   const candidate=rows.filter(([i,count])=>!protectedColors.has(i)&&!rejectedColors.has(i)&&count/rawTotal<.04&&Math.hypot(labs[i][1],labs[i][2])>.06).map(([i,count])=>({i,score:count*nearest(labs[i],selected,labs).error})).sort((a,b)=>b.score-a.score)[0];
   if(!candidate||candidate.score<rawTotal*.000001)break;protect(candidate.i);
  }
 }
 // Discrete Lloyd refinement: cluster centers must always be actual MARD colors.
 for(let pass=0;pass<4;pass++){
  const clusters=new Map(selected.map(i=>[i,{weight:0,sum:[0,0,0]}]));
  for(let i=0;i<targets.length;i++)if(targets[i]){const c=clusters.get(nearest(targets[i],selected,labs).index);c.weight+=weights[i];for(let k=0;k<3;k++)c.sum[k]+=targets[i][k]*weights[i];}
  const next=[...new Set(selected.map(i=>{const c=clusters.get(i);return protectedColors.has(i)?i:c.weight?nearest(c.sum.map(v=>v/c.weight),all,labs).index:i;}))];
  if(next.join(',')===selected.join(',')||objective(targets,weights,next,labs)>=objective(targets,weights,selected,labs)-1e-12)break;selected=next;
 }
 selected=rebalancePalette(rows,selected,protectedColors,targets,weights,labs,limit);
 let cells=targets.map(t=>t?nearest(t,selected,labs).index:null);
 const referenceCells=cells.slice();
 if(smallDetail){
  const cellVotes=new Map();
  // Choose a source-supported bead color rather than a mixed intermediate color at edges.
  // Central votes carry more weight, so eyes/lines are not drowned out by surrounding skin/fur.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x;if(cells[i]===null)continue;const votes=new Map();
   for(const sample of detailSamples.get(i)??[]){
    const color=nearest(sample.lab,selected,labs).index,w=sample.w;
    votes.set(color,(votes.get(color)??0)+w);
   }
   cellVotes.set(i,votes);
   const primary=[...votes].sort((a,b)=>b[1]-a[1])[0];if(!primary)continue;
   const [candidate,support]=primary,total=[...votes.values()].reduce((a,b)=>a+b,0),error=perceptualDistance(targets[i],labs[candidate]),baselineError=perceptualDistance(targets[i],labs[cells[i]]);
   const neighbors=[x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1].filter(n=>n>=0&&targets[n]);
   const neighborLight=neighbors.length?neighbors.reduce((sum,n)=>sum+targets[n][0],0)/neighbors.length:targets[i][0];
   const darkDetail=labs[candidate][0]<.3&&support/total>=.6&&neighborLight-targets[i][0]>.06;
   if(error<=baselineError*1.1+.0002||darkDetail)cells[i]=candidate;
  }
  // Resolve ambiguous near-shade votes using neighboring agreement, without blending RGB
  // or replacing a strongly supported dark outline with a light region.
  for(let pass=0;pass<2;pass++){
   const current=cells;cells=current.slice();
   for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x,color=current[i],votes=cellVotes.get(i);if(color===null||!votes)continue;
    const neighbors=new Map();for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy){const c=current[i+dy*width+dx];if(c!==null)neighbors.set(c,(neighbors.get(c)??0)+1);}
    const count=votes.get(color)??0,same=neighbors.get(color)??0;
    for(const [candidate,n] of [...neighbors].sort((a,b)=>b[1]-a[1])){
     const support=votes.get(candidate)??0;
     const fits=perceptualDistance(targets[i],labs[candidate])<=perceptualDistance(targets[i],labs[referenceCells[i]])*1.1+.0002;
     if(candidate!==color&&n>=4&&n>=same+2&&support>=count*.65&&fits&&Math.sqrt(perceptualDistance(labs[color],labs[candidate]))<.05){cells[i]=candidate;break;}
    }
   }
  }
 }
 // Applies to every photo resolution, independently of optional small-grid source voting.
 if(options.regionRefinement!==false)cells=refinePhotoRegions(cells,targets,selected,labs,width,height);
 const strength=Math.max(0,Math.min(4,Math.round(options.speckleReduction??0)));
 for(let pass=0;pass<strength;pass++){
  const current=cells;cells=current.slice();
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const i=y*width+x,color=current[i];if(color===null)continue;const counts=new Map();
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy){const c=current[i+dy*width+dx];if(c!==null)counts.set(c,(counts.get(c)??0)+1);}
   const [replacement,count]=[...counts].sort((a,b)=>b[1]-a[1])[0]??[];
   if(count>=5&&(counts.get(color)??0)<=1&&Math.sqrt(perceptualDistance(labs[color],labs[replacement]))<.018+strength*.008&&perceptualDistance(targets[i],labs[replacement])<=perceptualDistance(targets[i],labs[color])+(.006*strength)**2)cells[i]=replacement;
  }
 }
 const result=cells.map(i=>i===null?null:palette[i].id);
 return {width,height,cells:result,colorsUsed:new Set(result.filter(c=>c!==null)).size,totalBeads:result.filter(c=>c!==null).length};
}
