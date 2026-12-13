import {optimizedPhotoToBeads as convertPhoto,samplePhotoAreas,rgbToOklab,perceptualDistance,photoDistance} from './photo-conversion.mjs';
import {palette as defaultPalette} from './vendor/jett/palette.mjs';

// Connected source regions, with bounded color range: smooth gradients cannot
// chain together across the whole picture. Narrow ridges stay independent.
export function connectedPhotoRegions(samples,width,height,occupied){
 const count=width*height,targets=samples.map((s,i)=>s&&occupied[i]?rgbToOklab(s.rgb):null),parent=Int32Array.from({length:count},(_,i)=>i),sizes=new Uint32Array(count),sums=new Array(count),low=new Array(count),high=new Array(count),locked=new Uint8Array(count),edges=[];
 const threshold=.022+.022/(1+(Math.max(width,height)/72)**2),rangeLimit=threshold*1.8,varianceLimit=threshold**2*.35,squared=new Float64Array(count);
 const at=(x,y)=>x>=0&&x<width&&y>=0&&y<height?targets[y*width+x]:null;
 for(let i=0;i<count;i++)if(targets[i]){
  const t=targets[i],x=i%width,y=Math.floor(i/width);sizes[i]=1;sums[i]=t.slice();low[i]=t.slice();high[i]=t.slice();squared[i]=t.reduce((sum,v)=>sum+v*v,0);
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
   const a=at(x-dx,y-dy),b=at(x+dx,y+dy);if(!a||!b)continue;
   const da=perceptualDistance(t,a),db=perceptualDistance(t,b),contrast=Math.min(da,db);if(contrast<.000025)continue;
   const dot=t.reduce((sum,v,k)=>sum+(v-a[k])*(v-b[k]),0),along=[at(x-dy,y+dx),at(x+dy,y-dx)].filter(Boolean);
   if(dot>.7*Math.sqrt(da*db)&&along.length&&along.every(s=>perceptualDistance(t,s)<contrast*.25)){locked[i]=1;break;}
  }
  for(const n of [x<width-1?i+1:-1,y<height-1?i+width:-1])if(n>=0&&targets[n]){const d=perceptualDistance(t,targets[n]);if(d<threshold**2)edges.push({i,n,d});}
 }
 const root=i=>{let p=i;while(parent[p]!==p)p=parent[p];while(parent[i]!==i){const n=parent[i];parent[i]=p;i=n;}return p;};
 for(const {i,n} of edges.sort((a,b)=>a.d-b.d||a.i-b.i||a.n-b.n)){
  if(locked[i]||locked[n])continue;
  let a=root(i),b=root(n);if(a===b)continue;
  const size=sizes[a]+sizes[b],sum=sums[a].map((v,k)=>v+sums[b][k]),mean=sum.map(v=>v/size),variance=(squared[a]+squared[b])/size-mean.reduce((s,v)=>s+v*v,0);
  if(variance>varianceLimit||low[a].some((v,k)=>Math.max(high[a][k],high[b][k])-Math.min(v,low[b][k])>rangeLimit))continue;
  if(sizes[a]<sizes[b])[a,b]=[b,a];
  parent[b]=a;sizes[a]=size;sums[a]=sum;squared[a]+=squared[b];for(let k=0;k<3;k++){low[a][k]=Math.min(low[a][k],low[b][k]);high[a][k]=Math.max(high[a][k],high[b][k]);}
 }
 const labels=new Int32Array(count).fill(-1),regions=new Map();
 for(let i=0;i<count;i++)if(targets[i]){const id=root(i);labels[i]=id;let region=regions.get(id);if(!region){region={size:0,rgb:[0,0,0],weight:0};regions.set(id,region);}const w=samples[i].coverage;region.size++;region.weight+=w;for(let k=0;k<3;k++)region.rgb[k]+=samples[i].rgb[k]*w;}
 for(const region of regions.values())region.rgb=region.rgb.map(v=>v/region.weight);
 return {labels,regions};
}

export function optimizedPhotoToBeads(data,sw,sh,options){
 const baseline=convertPhoto(data,sw,sh,options),{width,height}=baseline,palette=options.palette??defaultPalette;
 if(!baseline.totalBeads)return baseline;
 if((options.backgroundMode??'keep')!=='keep'||options.speckleReduction>0)return baseline;
 const samples=samplePhotoAreas(data,sw,sh,width,height),occupied=baseline.cells.map(id=>id!==null),{labels,regions}=connectedPhotoRegions(samples,width,height,occupied),colors=new Map(palette.map(p=>[p.id,rgbToOklab(p.rgb)])),available=[...new Set(baseline.cells.filter(id=>id!==null))],targets=samples.map(s=>s?rgbToOklab(s.rgb):null),cells=baseline.cells.slice();
 for(const region of regions.values())region.members=[];
 for(let i=0;i<labels.length;i++)if(labels[i]>=0)regions.get(labels[i]).members.push(i);
 for(const region of regions.values()){
  const members=region.members;if(members.length<2)continue;
  const costs=available.map(id=>members.map(i=>photoDistance(targets[i],colors.get(id)))),totals=costs.map(row=>row.reduce((a,b)=>a+b,0)),base=totals.indexOf(Math.min(...totals)),chosen=[base];let errors=costs[base].slice();
  // A region shares a small family of actual bead colors: a base shade and,
  // where supported by enough cells, a shadow/highlight rather than one flat fill.
  while(chosen.length<3){
   let best=-1,gain=members.length*.000035;
   for(let c=0;c<available.length;c++)if(!chosen.includes(c)){
    const a=colors.get(available[c]),b=colors.get(available[base]);if(Math.hypot(a[1]-b[1],a[2]-b[2])>.045)continue;
    let improvement=0,support=0;for(let j=0;j<members.length;j++)if(costs[c][j]<errors[j]){improvement+=errors[j]-costs[c][j];support++;}
    if(support>=Math.max(2,Math.ceil(members.length*.08))&&improvement>gain){gain=improvement;best=c;}
   }
   if(best<0)break;chosen.push(best);errors=errors.map((v,j)=>Math.min(v,costs[best][j]));
  }
  let before=0,after=0;const proposed=[];
  for(let j=0;j<members.length;j++){
   const i=members[j],old=baseline.cells[i],oldError=perceptualDistance(targets[i],colors.get(old));let best=chosen[0];for(const c of chosen)if(costs[c][j]<costs[best][j])best=c;
   let id=available[best],error=perceptualDistance(targets[i],colors.get(id));
   if(oldError<1e-10||error>oldError*1.15+.0001){id=old;error=oldError;}
   proposed.push(id);before+=oldError;after+=error;
  }
  if(after>before+1e-12)continue;
  const replacements=new Map(members.map((i,j)=>[i,proposed[j]]));let oldEdges=0,newEdges=0;
  for(const i of members){const x=i%width,y=Math.floor(i/width);
   for(const n of [x>0?i-1:-1,x<width-1?i+1:-1,y>0?i-width:-1,y<height-1?i+width:-1]){
    if(n<0||cells[n]===null||labels[n]===labels[i]&&n<i||perceptualDistance(targets[i],targets[n])<=.0025)continue;
    const a=colors.get(cells[i]),b=colors.get(cells[n]),nextA=colors.get(replacements.get(i)),nextB=colors.get(replacements.get(n)??cells[n]);
    for(let k=0;k<3;k++){const delta=targets[i][k]-targets[n][k];oldEdges+=((a[k]-b[k])-delta)**2;newEdges+=((nextA[k]-nextB[k])-delta)**2;}
   }
  }
  if(newEdges>oldEdges+1e-12)continue;
  const affected=new Set(members);
  for(const i of members){const x=i%width,y=Math.floor(i/width);for(const n of [x>0?i-1:-1,x<width-1?i+1:-1,y>0?i-width:-1,y<height-1?i+width:-1])if(n>=0)affected.add(n);}
  const isolated=(i,value)=>{const x=i%width,y=Math.floor(i/width),color=value(i);if(x===0||y===0||x===width-1||y===height-1||color===null)return 0;return [i-1,i+1,i-width,i+width].every(n=>value(n)!==null&&value(n)!==color)?1:0;};
  let oldFragments=0,newFragments=0;
  for(const i of affected){oldFragments+=isolated(i,n=>cells[n]);newFragments+=isolated(i,n=>replacements.get(n)??cells[n]);}
  if(newFragments<=oldFragments)for(let j=0;j<members.length;j++)cells[members[j]]=proposed[j];
 }
 return {...baseline,cells,colorsUsed:new Set(cells.filter(id=>id!==null)).size};
}
