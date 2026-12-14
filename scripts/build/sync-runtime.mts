import { copyOrtWasm } from './copy-ort-wasm.mts';
import { copyRuffle } from './copy-ruffle.mts';
import { copyTfjsWasm } from './copy-tfjs-wasm.mts';

await Promise.all([copyTfjsWasm(), copyOrtWasm(), copyRuffle()]);
