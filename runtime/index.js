import {
    Bone, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial,
    Skeleton, SkinnedMesh, Uint16BufferAttribute,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/** Return the full glTF result, including its scene and animation clips. */
export function loadGLB(source, loader = new GLTFLoader()) {
    return source instanceof ArrayBuffer
        ? loader.parseAsync(source, '')
        : loader.loadAsync(String(source))
}

/** Decode makehuman-data 0.0.2 body quads, excluding helper and joint geometry. */
export function createHuman(model, material = new MeshStandardMaterial()) {
    const { vertices, faces, uvs, skinIndices, skinWeights, bones } = model
    if (model.influencesPerVertex !== 4 || model.scale !== 1 || faces.length % 10 ||
        skinIndices.length !== vertices.length / 3 * 4 || skinWeights.length !== skinIndices.length) {
        throw new Error('Unsupported MakeHuman model layout')
    }

    // UV seams can give the same source vertex several render vertices.
    const lookup = new Map()
    const sources = [], positions = [], uv = [], joints = [], weights = [], indices = []
    for (let i = 0; i < faces.length; i += 10) {
        if (faces[i] !== 11) throw new Error('Expected textured MakeHuman quads')
        if (model.materials[faces[i + 5]].DbgName !== 'body') continue
        const quad = []
        for (let n = 0; n < 4; n++) {
            const v = faces[i + 1 + n], t = faces[i + 6 + n]
            const key = v + '/' + t
            if (!lookup.has(key)) {
                lookup.set(key, sources.length)
                sources.push(v)
                positions.push(...vertices.slice(v * 3, v * 3 + 3))
                uv.push(uvs[0][2 * t], uvs[0][2 * t + 1])
                joints.push(...skinIndices.slice(v * 4, v * 4 + 4))
                weights.push(...skinWeights.slice(v * 4, v * 4 + 4))
            }
            quad.push(lookup.get(key))
        }
        const [a, b, c, d] = quad
        indices.push(a, b, d, b, c, d)
    }
    if (!indices.length) throw new Error('Missing body faces')
    const geometry = new BufferGeometry()
    geometry.setIndex(indices)
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    geometry.computeVertexNormals()

    const mesh = new SkinnedMesh(geometry, material)
    const rig = bones.map(({ name, pos, rotq, scl }) => {
        const bone = new Bone()
        bone.name = name
        bone.position.fromArray(pos)
        bone.quaternion.fromArray(rotq)
        bone.scale.fromArray(scl)
        return bone
    })
    bones.forEach(({ parent }, i) => {
        if (parent >= i || parent < -1) throw new Error('Invalid parent bone')
        const owner = parent === -1 ? mesh : rig[parent]
        owner.add(rig[i])
    })
    mesh.normalizeSkinWeights()
    mesh.bind(new Skeleton(rig))

    /** Bind the optional targets.bin once, then replace weights on each edit. */
    function bindTargets(manifest, buffer) {
        const names = Object.keys(manifest.targets).sort()
        const data = new Int16Array(buffer)
        if (data.length !== names.length * vertices.length) throw new Error('Target size mismatch')
        const offsets = new Map(names.map((name, i) => [name, i * vertices.length]))
        return (values = {}) => {
            const active = Object.entries(values)
            for (const [name, value] of active) {
                if (!offsets.has(name) || !Number.isFinite(value)) throw new Error('Invalid target ' + name)
            }
            const position = geometry.attributes.position
            position.array.set(positions)
            for (const [name, value] of active) {
                const offset = offsets.get(name)
                sources.forEach((v, i) => {
                    for (let axis = 0; axis < 3; axis++) {
                        position.array[i * 3 + axis] += data[offset + v * 3 + axis] * value * 0.001
                    }
                })
            }
            position.needsUpdate = true
            geometry.computeVertexNormals()
            geometry.computeBoundingBox()
            geometry.computeBoundingSphere()
            mesh.boundingBox = mesh.boundingSphere = null
        }
    }
    return { mesh, bindTargets }
}

export async function loadHuman(baseUrl, material) {
    const base = String(baseUrl).replace(/\/?$/, '/')
    async function read(path) {
        const response = await fetch(base + path)
        if (!response.ok) throw new Error(`HTTP ${response.status} loading ${path}`)
        return response.json()
    }
    const { model } = await read('resources.json')
    return createHuman(await read('models/' + model), material)
}
