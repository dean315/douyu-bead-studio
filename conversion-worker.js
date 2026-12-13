import {imageDataToBeads} from './vendor/jett/conversion.mjs';
import {optimizedPhotoToBeads} from './photo-regions.mjs';
import {basicPalette,completePalette} from './vendor/jett/palette.mjs';
self.onmessage=({data:request})=>{
 try{
  const {width,height,maxColors,paletteId,generationStyle,photoEnhancement,smallGridDetail,speckleReduction,backgroundMode,tolerance}=request.options;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<8||height<8||width>256||height>256||!Number.isInteger(maxColors)||maxColors<2||maxColors>64)throw Error('转换尺寸或颜色数量无效。');
  const palette=paletteId==='mard-291-v1'?completePalette:basicPalette;
  const started=performance.now();
  const convert=generationStyle==='realistic'&&photoEnhancement!==false?optimizedPhotoToBeads:imageDataToBeads;
  const result=convert(new Uint8ClampedArray(request.buffer),request.sourceWidth,request.sourceHeight,{width,height,maxColors,palette,generationStyle,smallGridDetail,speckleReduction,backgroundMode,tolerance,backgroundColor:[255,255,255]});
  const indices=new Map(palette.map((p,i)=>[p.id,i]));
  self.postMessage({id:request.id,result:{...result,paletteId,cells:result.cells.map(c=>c===null?-1:indices.get(c)),duration:Math.round(performance.now()-started)}});
 }catch(e){self.postMessage({id:request.id,error:e.message||'照片转换失败。'});}
};
