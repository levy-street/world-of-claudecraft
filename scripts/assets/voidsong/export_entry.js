import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createVoidsong } from './model.js';

window.exportVoidsong = async () => {
  const glb = await new GLTFExporter().parseAsync(createVoidsong(), { binary: true });
  const bytes = new Uint8Array(glb);
  let data = '';
  for (let i = 0; i < bytes.length; i += 8192)
    data += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(data);
};
