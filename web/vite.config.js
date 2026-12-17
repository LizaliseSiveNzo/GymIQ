/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {homePlugin} from './build/homePlugin.js';
import {offlinePlugin} from './build/offlinePlugin.js';
import {execSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {unifiedPath,unifiedHash} from './src/lib/androidInstaller.js';

// The direct link hands the signed file straight to the phone's download manager.
// Fail a release if its public attachment differs from the approved build.
function checkAndroidInstaller(){
  return {name:'gymiq-check-installer',apply:'build',buildStart(){
    const file=readFileSync(new URL('./public'+unifiedPath,import.meta.url));
    if(createHash('sha256').update(file).digest('hex')!==unifiedHash){
      this.error('Android installer does not match the approved release checksum.');
    }
  }};
}

const require = createRequire(import.meta.url);
const poseRuntimeFiles = ['vision_wasm_internal.js','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm','vision_wasm_module_internal.js','vision_wasm_module_internal.wasm'];
function poseRuntime(){return {name:'pose-runtime',configureServer(server){server.middlewares.use('/pose-runtime',(req,res,next)=>{const name=decodeURIComponent((req.url||'').split('?')[0].replace(/^\//,''));if(!poseRuntimeFiles.includes(name))return next();res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript');res.end(readFileSync(require.resolve(`@mediapipe/tasks-vision/${name}`)));});},generateBundle(){for(const name of poseRuntimeFiles)this.emitFile({type:'asset',fileName:`pose-runtime/${name}`,source:readFileSync(require.resolve(`@mediapipe/tasks-vision/${name}`))});}};}

function buildId(){
 if(process.env.VERCEL_GIT_COMMIT_SHA)return process.env.VERCEL_GIT_COMMIT_SHA.slice(0,7);
 try{return execSync('git rev-parse --short HEAD',{encoding:'utf8'}).trim();}catch{return 'dev';}
}

export default defineConfig({
  plugins: [checkAndroidInstaller(),react(),poseRuntime(),homePlugin(),offlinePlugin()],
  define: { __APP_BUILD__: JSON.stringify(buildId()) },
  build:{rollupOptions:{output:{manualChunks(id){
    if(/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run\/router)\//.test(id))return 'react-vendor';
    if(id.includes('/node_modules/@supabase/'))return 'supabase-vendor';
  }}}},
  server: { port: 5173 },
  // Vitest (Phase 0 scaffold): engine unit tests live under src as *.test.js
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
