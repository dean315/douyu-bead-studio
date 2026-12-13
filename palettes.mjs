import {basicPalette,completePalette} from './vendor/jett/palette.mjs';
const adapt=colors=>colors.map(p=>({code:p.primaryCode,name:p.name,hex:p.hex,id:p.id,group:p.group}));
export const MARD_BASIC=adapt(basicPalette),MARD_COMPLETE=adapt(completePalette);
export const MARD_PALETTES={'mard-221-v1':MARD_BASIC,'mard-291-v1':MARD_COMPLETE};
export function paletteLabel(id){return id==='mard-221-v1'?'MARD 基础 221 色':id==='mard-291-v1'?'MARD 完整 291 色':'通用 48 色';}
export function contrastingText(hex){const [r,g,b]=hex.slice(1).match(/../g).map(x=>{const v=parseInt(x,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b<.179?'#ffffff':'#000000';}
