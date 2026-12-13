// Adapted from Jett-Wu/Perler_Beads_Generator, MIT, Copyright (c) 2026 Jett-Wu.
// Pinned aa360a1d50f9dd3d87a30354960f3f718bd412a4; see vendor/jett/LICENSE.txt.
import {hexToRgb,colorDistance,nearestPaletteColor} from './vendor/jett/palette.mjs';
import {stats} from './model.mjs';
export const DEFAULT_ADJUSTMENTS={brightness:0,contrast:0,saturation:0,temperature:0,hue:0};
export const ADJUSTMENT_FIELDS=[['brightness','亮度',-50,50,'%'],['contrast','对比度',-50,50,'%'],['saturation','饱和度',-50,50,'%'],['temperature','色温',-50,50,'%'],['hue','色相',-180,180,'°']];
const paletteCache=new WeakMap();
function adapted(palette){if(!paletteCache.has(palette))paletteCache.set(palette,palette.map((p,i)=>({...p,id:String(i),rgb:hexToRgb(p.hex)})));return paletteCache.get(palette);}
function validate(cells,palette){if(!Array.isArray(cells)||!palette.length||cells.some(c=>!Number.isInteger(c)||c < -1||c>=palette.length))throw Error('无效的图纸颜色。');}
function collectLayerColorStats(cells,palette){const counts=new Map();for(const id of cells)if(id!==null)counts.set(id,(counts.get(id)??0)+1);return [...counts].map(([id,count])=>({id,count,color:palette[Number(id)]})).sort((a,b)=>b.count-a.count);}
export function changeSummary(before,cells){const mapping=new Map();let changed=0;for(let i=0;i<cells.length;i++)if(cells[i]!==before[i]){changed++;const from=before[i],to=cells[i],key=from+':'+to,row=mapping.get(key)??{from,to,count:0};row.count++;mapping.set(key,row);}return {cells,changed,beforeColors:stats(before).length,afterColors:stats(cells).length,mapping:[...mapping.values()].sort((a,b)=>b.count-a.count)};}
export function cleanupColors(cells,palette,strength=2){validate(cells,palette);if(!Number.isInteger(strength)||strength<1||strength>4)throw Error('颜色整理强度需要为 1–4。');const result=mergeCloseLayerColors(cells.map(c=>c<0?null:String(c)),adapted(palette),strength);return changeSummary(cells,result.cells.map(id=>id===null?-1:Number(id)));}
export function adjustColors(cells,palette,values={}){validate(cells,palette);const settings={...DEFAULT_ADJUSTMENTS,...values};for(const [key,,min,max] of ADJUSTMENT_FIELDS)if(!Number.isFinite(settings[key])||settings[key]<min||settings[key]>max)throw Error('无效的颜色调整参数。');if(Object.values(settings).every(v=>v===0))return changeSummary(cells,cells.slice());const colors=adapted(palette),cache=new Map();return changeSummary(cells,cells.map(c=>{if(c<0)return -1;if(!cache.has(c))cache.set(c,Number(nearestPaletteColor(adjustRgb(colors[c].rgb,settings),colors).id));return cache.get(c);}));}
export function recolorCells(cells,source,target){if(source<0||source===target)return {cells:cells.slice(),changed:0};let changed=0;return {cells:cells.map(c=>{if(c!==source)return c;changed++;return target;}),changed};}
function adjustRgb(rgb                          , adjustments                    )                           {
  const contrastValue = adjustments.contrast * 2.55;
  const contrastFactor = (259 * (contrastValue + 255)) / (255 * (259 - contrastValue));
  const warmed                           = [
    clampByte(rgb[0] + adjustments.temperature * 1.35),
    clampByte(rgb[1] + adjustments.temperature * 0.28),
    clampByte(rgb[2] - adjustments.temperature * 1.35),
  ];
  const contrasted = warmed.map((channel) => clampByte(contrastFactor * (channel - 128) + 128 + adjustments.brightness * 2.55))                            ;
  const hsl = rgbToHsl(contrasted);
  hsl.h = (hsl.h + adjustments.hue + 360) % 360;
  hsl.s = Math.max(0, Math.min(1, hsl.s * (1 + adjustments.saturation / 100)));
  return hslToRgb(hsl.h, hsl.s, hsl.l);
}

function mergeCloseLayerColors(
  cells                      ,
  activePalette                                            ,
  strength        ,
)                                                   {
  const stats = collectLayerColorStats(cells, activePalette);
  if (stats.length < 2) return { cells, changed: 0 };
  const level = Math.max(1, Math.min(4, Math.round(strength)));
  const replacements = new Map                ();
  const sorted = [...stats].sort((a, b) => a.count - b.count);
  sorted.forEach((source) => {
    const target = stats
      .filter((candidate) => candidate.id !== source.id && candidate.count >= source.count)
      .map((candidate) => ({
        candidate,
        distance: colorDistance(source.color.rgb, candidate.color.rgb),
      }))
      .filter((item) => areLayerColorsClose(source.color, item.candidate.color, level))
      .sort((a, b) => {
        const aScore = a.distance - Math.min(18, Math.log2(a.candidate.count + 1) * 2.2);
        const bScore = b.distance - Math.min(18, Math.log2(b.candidate.count + 1) * 2.2);
        return aScore - bScore;
      })[0]?.candidate;
    if (target) replacements.set(source.id, replacements.get(target.id) ?? target.id);
  });
  if (replacements.size === 0) return { cells, changed: 0 };
  let changed = 0;
  const next = cells.map((colorId) => {
    if (!colorId) return null;
    const replacement = replacements.get(colorId);
    if (!replacement || replacement === colorId) return colorId;
    changed += 1;
    return replacement;
  });
  return { cells: next, changed };
}

function areLayerColorsClose(
  from                                          ,
  to                                          ,
  strength        ,
)          {
  const level = Math.max(1, Math.min(4, Math.round(strength)));
  const fromChroma = rgbChroma(from.rgb);
  const toChroma = rgbChroma(to.rgb);
  const fromLum = rgbLuminance(from.rgb);
  const toLum = rgbLuminance(to.rgb);
  const fromHsl = rgbToHsl(from.rgb);
  const toHsl = rgbToHsl(to.rgb);
  const neutral = fromChroma < 34 && toChroma < 34;
  const vivid = fromChroma > 72 || toChroma > 72;
  const luminanceGap = Math.abs(fromLum - toLum);
  const chromaGap = Math.abs(fromChroma - toChroma);
  const hueGap = Math.min(Math.abs(fromHsl.h - toHsl.h), 360 - Math.abs(fromHsl.h - toHsl.h));
  const distance = colorDistance(from.rgb, to.rgb);

  if (neutral) {
    return distance <= [0, 48, 68, 88, 108][level] && luminanceGap <= [0, 30, 44, 60, 76][level];
  }

  if (vivid && hueGap > [0, 12, 18, 28, 38][level]) return false;
  if (chromaGap > [0, 30, 44, 60, 76][level]) return false;
  if (luminanceGap > [0, 34, 50, 68, 84][level]) return false;

  const distanceLimit = vivid ? [0, 34, 50, 66, 82][level] : [0, 44, 64, 84, 104][level];
  if (distance <= distanceLimit) return true;

  return hueGap <= [0, 14, 24, 36, 48][level] && distance <= distanceLimit * 1.18;
}

function rgbChroma(rgb                          )         {
  return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]);
}

function rgbLuminance(rgb                          )         {
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function clampByte(value        )         {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function rgbToHsl([r, g, b]                          )                                      {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: lightness };
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return { h: hue * 60, s: saturation, l: lightness };
}

function hslToRgb(hue        , saturation        , lightness        )                           {
  if (saturation === 0) {
    const value = clampByte(lightness * 255);
    return [value, value, value];
  }
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  const hk = hue / 360;
  const convert = (t        ) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return [clampByte(convert(hk + 1 / 3) * 255), clampByte(convert(hk) * 255), clampByte(convert(hk - 1 / 3) * 255)];
}

