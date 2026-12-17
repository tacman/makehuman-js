import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { createHuman, loadHuman, loadGLB } from '@tacman/human-three'

const root = 'node_modules/makehuman-data/'
const read = path => JSON.parse(readFileSync(root + path))
const model = read('public/data/models/human_full_size.json')

test('body topology, skin binding and rest pose', () => {
    const { mesh } = createHuman(model)
    assert.equal(mesh.geometry.index.count, 13378 * 6)
    assert.equal(mesh.skeleton.bones.length, 326)
    const rest = new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, 0)
    assert.ok(mesh.getVertexPosition(0, new Vector3()).distanceTo(rest) < 1e-5)
    assert.throws(() => createHuman({ ...model, faces: Array(10).fill(0) }), /quads/)
})

test('real binary targets apply without accumulating and reset exactly', () => {
    const { mesh, bindTargets } = createHuman(model)
    const manifest = read('src/json/targets/target-list.json')
    assert.throws(() => bindTargets(manifest, new ArrayBuffer(0)), /size/)
    const binary = readFileSync(root + 'public/data/targets/targets.bin')
    const apply = bindTargets(manifest, binary.buffer)
    const positions = mesh.geometry.attributes.position.array
    const rest = positions.slice()
    const chin = { 'data/targets/chin/chin-triangle.target': 1 }
    apply(chin)
    assert.ok(positions.some((v, i) => v !== rest[i]))
    const changed = positions.slice()
    apply(chin)
    assert.deepEqual(positions, changed)
    assert.throws(() => apply({ unknown: 1 }), /Invalid target/)
    apply()
    assert.deepEqual(positions, rest)
})

test('asset URLs resolve under the supplied base', async t => {
    const files = new Map([['/assets/resources.json', { model: 'test.json' }], ['/assets/models/test.json', model]])
    t.mock.method(globalThis, 'fetch', async url => files.has(url) ? Response.json(files.get(url)) : new Response(null, { status: 404 }))
    assert.ok((await loadHuman('/assets')).mesh.isSkinnedMesh)
    await assert.rejects(loadHuman('/missing/'), /404/)
})

test('glTF loader returns scene and clips', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({asset:{version:'2.0'}, scenes:[{nodes:[0]}], nodes:[{name:'Actor'}]}))
    const result = await loadGLB(bytes.buffer)
    assert.ok(result.scene.getObjectByName('Actor'))
    assert.deepEqual(result.animations, [])
})
