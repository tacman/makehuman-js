# @tacman/human-three

An experimental ES module for Three.js 0.187.x. Use a Blender GLB for a finished character or build an editable body from makehuman-data 0.0.2. No framework or build step is required.

This fork targets the open-source **MakeHuman** ecosystem. Human Generator 3D (HumGen) is a separate Blender add-on with its own API and assets. This package does not run HumGen or edit its presets.

## Browser installation with Symfony AssetMapper

Copy `runtime/index.js` to `assets/lib/human-three.js` and add these entries to `importmap.php` if absent.

```php
'@tacman/human-three' => ['path' => './assets/lib/human-three.js'],
'three' => ['version' => '0.187.0'],
'three/addons/loaders/GLTFLoader.js' => ['version' => '0.187.0'],
```

Run `php bin/console importmap:install`. Use the imports below directly in your application module. Node is optional for development tests.

## Optional npm installation from the fork

```sh
npm install github:tacman/makehuman-js three@0.187.0
```

## Blender

Export a character as glTF Binary (.glb) with its rig, materials and animation clips. Serve the file from your application. The loader also accepts an ArrayBuffer or a configured GLTFLoader as the second argument for compressed assets.

```js
import { loadGLB } from '@tacman/human-three'

const { scene: actor, animations } = await loadGLB('/characters/actor.glb')
scene.add(actor)
```

The host owns the Three.js scene, animation mixer, render loop and resource disposal. No Blender add-on or commercial content is included.

## Editable MakeHuman body

Install makehuman-data@0.0.2 separately. Serve its public/data directory at /data/ and its src/json/targets/target-list.json at /target-list.json. The default body has a neutral material. Pass a Three.js material as the second argument to loadHuman or createHuman to customize it.

```js
import { loadHuman } from '@tacman/human-three'

const { mesh, bindTargets } = await loadHuman('/data/')
scene.add(mesh)

// Optional. The binary is about 138 MiB. Load once and reuse.
const manifest = await fetch('/target-list.json').then(r => r.json())
const binary = await fetch('/data/targets/targets.bin').then(r => r.arrayBuffer())
const apply = bindTargets(manifest, binary)
apply({ 'data/targets/chin/chin-triangle.target': 0.5 })
apply() // reset to rest shape
```

Each call replaces all weights. Use createHuman(modelJSON, material) for data already in memory. The importer expects the bundled quad format, binds the original skeleton and omits helper faces. Morphing changes vertices only. It does not refit joints, generate clothes, or implement the old high-level modifiers, proxy, pose and URL APIs.

## Development and origins

Use Node 22+ and run `npm ci` then `npm test`. Tests use the original model and target data. Only runtime code and documentation ship in the npm archive.

This rewrite derives from [makehuman-js](https://github.com/makehuman-js/makehuman-js), copyright 2016–2017 Mike Clark (wassname), under [AGPLv3](https://www.gnu.org/licenses/agpl-3.0.html). See [legacy](legacy/) for the original browser code, credits and licensing notes. Model data and Blender assets have separate terms.
