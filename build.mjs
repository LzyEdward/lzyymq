import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {buildAnatomicalHand} from './tools/compile-hand-anatomy.mjs';
import {buildPlayerArm} from './tools/compile-player-arm.mjs';
import {versionLocalAssets} from './tools/version-assets.mjs';
import {gzipSync} from 'node:zlib';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, 'dist');
const three = path.join(root, 'node_modules', 'three');
await mkdir(out,{recursive:true});await cp(path.join(root,'competition.css'),path.join(out,'competition.css'));
await mkdir(path.join(out, 'vendor', 'three', 'build'), { recursive: true });
await mkdir(path.join(out, 'vendor', 'three', 'addons', 'utils'), { recursive: true });
for(const file of ['player-movement.mjs','movement-panel.mjs','match-upgrade.css','rally-strategy.mjs','serve-play.mjs','rally-replay.mjs','network-sync.mjs','crowd-behavior.mjs'])await cp(path.join(root,file),path.join(out,file));
for (const file of ['index.html', 'style.css', 'favicon.svg', 'physics.mjs', 'controls.mjs', 'gameplay.mjs', 'player-styles.mjs', 'athlete.mjs', 'server.mjs', 'README.md', 'competition.mjs', 'tournament.mjs', 'tracking.mjs', 'interaction.mjs', 'interaction.css', 'aiming.mjs', 'aiming.css', 'eagle-eye.mjs', 'eagle-eye.css', 'home.css', 'technique-panel.mjs', 'technique.css', 'opponent-ai.mjs', 'LEVELS.md', 'THIRD-PARTY.md', '启动游戏.bat', '启动局域网.bat', 'lan-start.mjs']) await cp(path.join(root, file), path.join(out, file));
await cp(path.join(root,'athlete-real.mjs'),path.join(out,'athlete-real.mjs'));
await cp(path.join(root,'grip-rig.mjs'),path.join(out,'grip-rig.mjs'));
await cp(path.join(root,'school-uniform.mjs'),path.join(out,'school-uniform.mjs'));
await cp(path.join(root,'portrait-head.mjs'),path.join(out,'portrait-head.mjs'));
await cp(path.join(root,'mickey-model.mjs'),path.join(out,'mickey-model.mjs'));
for (const file of ['online-match.mjs', 'online-server.mjs', 'online-client.mjs', 'online-friends.mjs', 'online.css']) {
  await cp(path.join(root,file),path.join(out,file));
}
await cp(path.join(root,'court-shoe.mjs'),path.join(out,'court-shoe.mjs'));
await cp(path.join(root,'garment-surfaces.mjs'),path.join(out,'garment-surfaces.mjs'));
await cp(path.join(root,'court-net.mjs'),path.join(out,'court-net.mjs'));
await cp(path.join(root,'racket-finish.mjs'),path.join(out,'racket-finish.mjs'));
await cp(path.join(root,'court-surface.mjs'),path.join(out,'court-surface.mjs'));
await cp(path.join(root,'first-person-arm.mjs'),path.join(out,'first-person-arm.mjs'));
await cp(path.join(root,'player-arm.mjs'),path.join(out,'player-arm.mjs'));
await cp(path.join(root,'roof-structure.mjs'),path.join(out,'roof-structure.mjs'));
await cp(path.join(root,'assets'),path.join(out,'assets'),{recursive:true});
// Sculpt once at build time. Browsers download GPU-ready meshes instead of
// blocking input for several seconds while evaluating the implicit surface.
for(const [name,open] of [['grip',false],['open',true]])await writeFile(path.join(out,'assets',`hand-${name}.bin`),buildAnatomicalHand(open).bytes);
const armBytes=buildPlayerArm().bytes;
await writeFile(path.join(out,'assets','player-arm.bin'),armBytes);
await writeFile(path.join(out,'assets','player-arm.bin.gz'),gzipSync(armBytes,{level:9}));
await cp(path.join(root,'arena-layout.mjs'),path.join(out,'arena-layout.mjs'));
await cp(path.join(root,'arena-bowl.mjs'),path.join(out,'arena-bowl.mjs'));
for(const file of ['presentation.mjs','viewmodel.mjs','hand-sculpt.mjs','racket-model.mjs','skin-surface.mjs','motion.mjs','umpire.mjs','hall-details.mjs','net-material.mjs','footwork.mjs','render-budget.mjs'])await cp(path.join(root,file),path.join(out,file));
await writeFile(path.join(out, 'package.json'), JSON.stringify({ name: 'feather-court-portable', version: JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version, private: true, type: 'module', scripts: { start: 'node server.mjs' } }, null, 2) + '\n');
await cp(path.join(root, 'game.js'), path.join(out, 'game.js'));
for(const file of ['bootstrap.js','asset-loading.mjs','hand-surface.mjs','hand-pose.mjs','hall-surfaces.mjs','shuttle-model.mjs','woven-strings.mjs'])await cp(path.join(root,file),path.join(out,file));
await cp(path.join(three, 'build', 'three.module.js'), path.join(out, 'vendor', 'three', 'build', 'three.module.js'));
await cp(path.join(three, 'build', 'three.core.js'), path.join(out, 'vendor', 'three', 'build', 'three.core.js'));
const addon = await readFile(path.join(three, 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'), 'utf8');
await writeFile(path.join(out, 'vendor', 'three', 'addons', 'utils', 'BufferGeometryUtils.js'), addon.replaceAll("from 'three'", "from '../../build/three.module.js'"));
for (const file of ['LICENSE', 'README.md']) await cp(path.join(three, file), path.join(out, 'vendor', 'three', file));
// Content-based versions keep unchanged large assets cached between updates.
for(const file of ['hair-surface.mjs','sports-towel.mjs','render-loop.mjs','racket-frame.mjs','arm-nails.mjs'])await cp(path.join(root,file),path.join(out,file));
// Keep the tiny recovery UI independent of any external JS request. Even if
// the module CDN stalls, the page can show a retry instead of a frozen veil.
const htmlFile=path.join(out,'index.html');
// The source page uses release URLs for direct static hosting. Let the build
// assign content versions to those links so preloads match the imported files.
const sourceHtml=(await readFile(htmlFile,'utf8'))
 .replace(/  <script type="importmap">[\s\S]*?<\/script>\s*/,'  ')
 .replaceAll('three.module.min.js','three.module.js').replaceAll('three.core.min.js','three.core.js')
 .replace('assets/athlete-web.mjs','assets/athlete-data.mjs')
 .replace(/((?:src|href)="\.\/[^"?]+\.(?:mjs|js|css))\?v=[^"]+"/g,'$1"');
const start=await readFile(path.join(root,'bootstrap.js'),'utf8');
await writeFile(htmlFile,sourceHtml.replace(/<script id="court-start">[\s\S]*?<\/script>/,()=>'<script id="court-start">\n'+start+'\n  </script>'));
for(const file of ['racket-catalog.mjs','racket-gallery.mjs','racket-gallery.css','hall-context.mjs','tactics.mjs','tactics.css','match-mind.mjs','court-palette.mjs'])await cp(path.join(root,file),path.join(out,file));
for(const file of ['centre-court.mjs','match-court.css','rally-play.mjs','match-kit.mjs','camera-mode.mjs','training.mjs'])await cp(path.join(root,file),path.join(out,file));
for(const file of ['stand-audio.mjs','spectator-head.mjs'])await cp(path.join(root,file),path.join(out,file));
for(const file of ['sculpt.mjs','festival-kits.mjs','festival-models.mjs','studio.mjs','studio.css','courtside.mjs','player-cosmetics.mjs','scorecard.mjs','play-challenges.mjs'])await cp(path.join(root,file),path.join(out,file));
await cp(path.join(root,'docs'),path.join(out,'docs'),{recursive:true});
await versionLocalAssets(out);
await cp(path.join(root, 'node_modules', 'ws'), path.join(out, 'node_modules', 'ws'), {recursive:true});
console.log('Built self-contained offline game at dist/. Start with: npm run start');
