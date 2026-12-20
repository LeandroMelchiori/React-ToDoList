import {fileURLToPath} from 'node:url';
export default {
  root:fileURLToPath(new URL('.', import.meta.url)),
  publicDir:false,
  server:{host:'127.0.0.1',port:4188,strictPort:true}
};
