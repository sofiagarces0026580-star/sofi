import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.181.0/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/BokehPass.js';
import GUI from 'lil-gui';

const N = 100;
const noise = new Noise(Math.random());

const params = {
    minCuradores: N * 0.05,
    maxCuradores: N * 0.15,
    maxCuradoresLimit: N * 0.5,
    propagationInterval: 2000,		
    propagationProbability: 0.2,
    cureProbability: 1,
    curadorConversionProbability: 0.2,
    curadorCooldown: 5,
    infectedRepulsion: 0.5,
    attractionForce: 2, 
    maxForceIncrement: 0.05,
    frictionBase: 0.55,
    frictionHigh: 0.45,
    maxGraphRadius: 10,
    maxCenteringForce: 0.05
};

const gui = new GUI();

gui.add(params, 'minCuradores', 1, N * 0.5).step(N * 0.05).name('Min Curadores');
gui.add(params, 'maxCuradores', N * 0.1, N * 0.9).step(N * 0.05).name('Max Curadores').listen();
gui.add(params, 'maxCuradoresLimit', 1, N * 0.9).step(N * 0.05).name('Max Curadores Limit');
gui.add(params, 'propagationInterval', 100, 2000).step(100).name('Intervalo Propagación');
gui.add(params, 'propagationProbability', 0.01, 1).step(0.01).name('Probabilidad Contagio');
gui.add(params, 'cureProbability', 0.01, 1).step(0.01).name('Probabilidad Cura');
gui.add(params, 'curadorConversionProbability', 0, 1).step(0.01).name('Probabilidad Conversión');
gui.add(params, 'curadorCooldown', 0, 10).step(0.1).name('Curador cool down');
gui.add(params, 'maxForceIncrement', 0.01, 0.1).step(0.01).name('Incremento Máx. Fuerza');
gui.add(params, 'infectedRepulsion', 0.01, 2).step(0.01).name('Fuerza de repulsión');
gui.add(params, 'attractionForce', 0.01, 2).step(0.01).name('Fuerza de atracción');
gui.add(params, 'frictionBase', 0.1, 1).step(0.05).name('Fricción Base');
gui.add(params, 'frictionHigh', 0.1, 1).step(0.05).name('Fricción Alta');
gui.add(params, 'maxGraphRadius', 1, 100).step(1).name('Radio del grafo');
gui.add(params, 'maxCenteringForce', 0.01, 2).step(0.05).name('Fuerza Centrípeta');

// ---------------------------------------------------------
// MOUSE CONTROL + 3D POINT
// ---------------------------------------------------------
const mouse = new THREE.Vector2(0, 0);
const mousePoint = new THREE.Vector3();

window.addEventListener("mousemove", (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

// ---------------------------------------------------------

const nodes = [];
const edges = [];
let lastPropagationTime = 0;
let lastLinkUpdateTime = 0;
let curadores = [];
const curadoresChangeInterval = 5000;  
let lastChangeTime = 0;
const infectionInterval = 10000; 
let lastInfectionTime = 0;

let time = 0;
const radiusMin = 5;
const radiusMax = 30;
const rotationSpeed = 0.1; 
const zoomSpeed = 0.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    75, 
    window.innerWidth / window.innerHeight, 
    0.1, 
    1000
);

const renderer = new THREE.WebGLRenderer({
    precision: 'mediump'
});
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

composer.addPass(new BokehPass(scene, camera, {
    focus: 0.5,
    aperture: 0.025,
    maxblur: 0.18,
    width: window.innerWidth,
    height: window.innerHeight
}));

const controls = new OrbitControls(camera, renderer.domElement);

// ------------------------------------------------------
// NODOS + AMARILLOS
// ------------------------------------------------------

for (let i = 1; i <= N; i++) {
    nodes.push({
        id: i,
        position: new THREE.Vector3(
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 20
        ),
        infected: false,
        velocity: new THREE.Vector3()
    });
}

for (let i = 0; i < N; i++) {
    const numConexiones = Math.floor(Math.random() * N * 0.01) + 2;
    for (let j = 0; j < numConexiones; j++) {
        const targetIndex = Math.floor(Math.random() * N);
        if (
            targetIndex !== i &&
            !edges.some(e => 
                (e.source === nodes[i].id && e.target === nodes[targetIndex].id) ||
                (e.source === nodes[targetIndex].id && e.target === nodes[i].id)
            )
        ) {
            edges.push({ source: nodes[i].id, target: nodes[targetIndex].id });
        }
    }
}

const sphereGeometry = new THREE.SphereGeometry(0.3, 8, 8);

nodes.forEach(node => {
    const colorStr = getRandomNodeColor();
    const color = new THREE.Color(colorStr);
    node.baseColor = color.clone();
    const material = new THREE.MeshBasicMaterial({ color: color });
    node.mesh = new THREE.Mesh(sphereGeometry, material);
    node.mesh.position.copy(node.position);
    scene.add(node.mesh);
});

edges.forEach(edge => {
    const material = new THREE.LineBasicMaterial({ color: getEdgeColor() });
    const points = [new THREE.Vector3(), new THREE.Vector3()];
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, material);
    edge.line = line;
    scene.add(line);
});

camera.position.z = 10;

infectNode(nodes[0]);
curadores.push(nodes[N - 1]);

// -----------------------------------------------------------
// FONDO DE PARTÍCULAS
// -----------------------------------------------------------

const particleCount = 200;
const positions = new Float32Array(particleCount * 3);
for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 30;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 30;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
}

const particlesGeometry = new THREE.BufferGeometry();
particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

const loader = new THREE.TextureLoader();
const particleTexture = loader.load('public/bacteria.png');

const particlesMaterial = new THREE.PointsMaterial({
    size: 0.3,
    map: particleTexture,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffffff
});

const particleSystem = new THREE.Points(particlesGeometry, particlesMaterial);
scene.add(particleSystem);
const basePositions = positions.slice();

// ------------------------------------------------------------
// ANIMACIÓN PRINCIPAL
// ------------------------------------------------------------

function animate(time) {
    const elapsedTime = time * 0.0001;
    requestAnimationFrame(animate);

    applyForces();

    curadores.forEach(node => {
        if (node.curadorActiveCycles > 0) node.curadorActiveCycles--;
    });

    curadores = curadores.filter(node => node.curadorActiveCycles > 0);

    maintainMinCuradores();

    if (time - lastPropagationTime > params.propagationInterval) {
        propagateDisinformation();
        propagateCure();
        lastPropagationTime = time;
    }

    if (time - lastInfectionTime > infectionInterval) {
        infectRandomNode();
        lastInfectionTime = time;
    }

    updateMaxCuradores(time);
    updateEdgeColors();
    applyOrganicMovement();
    animateParticles(time);

    nodes.forEach(node => {
        node.mesh.position.copy(node.position);
    });

    if (time - lastLinkUpdateTime > 3000) {
        updateLinks();
        lastLinkUpdateTime = time;
    }

    edges.forEach(edge => {
        const s = nodes.find(n => n.id === edge.source);
        const t = nodes.find(n => n.id === edge.target);
        const positions = edge.line.geometry.attributes.position.array;

        positions[0] = s.position.x;
        positions[1] = s.position.y;
        positions[2] = s.position.z;

        positions[3] = t.position.x;
        positions[4] = t.position.y;
        positions[5] = t.position.z;

        edge.line.geometry.attributes.position.needsUpdate = true;
    });

    const radius = radiusMin +
        (radiusMax - radiusMin) *
        (0.5 + 0.5 * Math.sin(elapsedTime * zoomSpeed));

    const angle = elapsedTime * rotationSpeed;
    const cameraY = 10;
    const x = radius * Math.cos(angle);
    const z = radius * Math.sin(angle);

    controls.object.position.set(x, cameraY, z);
    camera.lookAt(controls.target);
    controls.update();
    composer.render(scene, camera);
}
animate();

// ------------------------------------------------------------
// REPULSIÓN DEL MOUSE – dentro de applyForces()
// ------------------------------------------------------------

function applyForces() {

    camera.updateMatrixWorld();
    mousePoint.set(mouse.x, mouse.y, 0.4);
    mousePoint.unproject(camera);

    nodes.forEach(node => {
        const dir = node.position.clone().sub(mousePoint);
        const dist = dir.length();
        const maxDist = 6;
        const strength = 0.08;

        if (dist < maxDist) {
            const force = (maxDist - dist) * strength;
            dir.normalize().multiplyScalar(force);
            node.velocity.add(dir);
        }
    });

    const baseRepulsion = 0.01;
    const infectedRepulsion = params.infectedRepulsion;
    const attractionForce = params.attractionForce;
    const maxForce = 2;
    const maxForceIncrement = params.maxForceIncrement;
    const minDistance = 5;
    const frictionBase = params.frictionBase;
    const frictionHigh = params.frictionHigh;
    const maxRadius = params.maxGraphRadius || 50;
    const maxCenteringForce = params.maxCenteringForce || 0.05;

    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            let nodeA = nodes[i];
            let nodeB = nodes[j];
            let dir = new THREE.Vector3().subVectors(nodeA.position, nodeB.position);
            let dist = dir.length();

            if (dist > 0) {
                let repulsionA = nodeA.infected ? infectedRepulsion : baseRepulsion;
                let repulsionB = nodeB.infected ? infectedRepulsion : baseRepulsion;
                let repulsion = (repulsionA + repulsionB) / 2;

                let forceMag = 0;
                if (dist < minDistance) {
                    forceMag = repulsion * (minDistance - dist);
                } else {
                    forceMag = repulsion / (dist * dist);
                }

                forceMag = Math.min(forceMag, maxForce);
                dir.normalize();

                let incrementA = dir.clone().multiplyScalar(forceMag);
                if (incrementA.length() > maxForceIncrement) {
                    incrementA.setLength(maxForceIncrement);
                }
                let incrementB = dir.clone().multiplyScalar(-forceMag);
                if (incrementB.length() > maxForceIncrement) {
                    incrementB.setLength(maxForceIncrement);
                }

                nodeA.velocity.add(incrementA);
                nodeB.velocity.add(incrementB);
            }
        }
    }

    edges.forEach(edge => {
        let s = nodes.find(n => n.id === edge.source);
        let t = nodes.find(n => n.id === edge.target);
        let dir = new THREE.Vector3().subVectors(t.position, s.position);
        let dist = dir.length();
        let forceMag = attractionForce * (dist * dist);

        forceMag = Math.min(forceMag, maxForce);
        dir.normalize();

        let incrementS = dir.clone().multiplyScalar(forceMag);
        if (incrementS.length() > maxForceIncrement)
            incrementS.setLength(maxForceIncrement);

        let incrementT = dir.clone().multiplyScalar(-forceMag);
        if (incrementT.length() > maxForceIncrement)
            incrementT.setLength(maxForceIncrement);

        s.velocity.add(incrementS);
        t.velocity.add(incrementT);
    });

    nodes.forEach(node => {
        const toCenter = node.position.clone().negate();
        const dist = node.position.length();

        if (dist > maxRadius) {
            let excess = dist - maxRadius;
            let centForce = Math.min(excess * 0.1, maxCenteringForce);
            toCenter.normalize().multiplyScalar(centForce);
            node.velocity.add(toCenter);
        }

        const speed = node.velocity.length();
        if (speed > 0.1) {
            node.velocity.multiplyScalar(frictionHigh);
        } else {
            node.velocity.multiplyScalar(frictionBase);
        }

        const newPos = node.position.clone().add(node.velocity);
        node.position.lerp(newPos, 0.5);
    });
}

// -----------------------------------------------------

function propagateDisinformation() {
    let newInfections = [];

    nodes.forEach(node => {
        if (node.infected) {
            edges.forEach(edge => {
                let neighborId = null;
                if (edge.source === node.id) neighborId = edge.target;
                else if (edge.target === node.id) neighborId = edge.source;

                if (neighborId !== null) {
                    let neighbor = nodes.find(n => n.id === neighborId);

                    if (
                        !neighbor.infected &&
                        !curadores.includes(neighbor) &&
                        Math.random() < params.propagationProbability
                    ) {
                        newInfections.push(neighbor);
                    }
                }
            });
        }
    });

    newInfections.forEach(node => {
        node.infected = true;
        node.mesh.material.color.set(0xaa8888);
    });
}

// -----------------------------------------------------

function propagateCure() {
    let newCures = [];
    let newCuradores = [];

    curadores.forEach(curador => {
        edges.forEach(edge => {
            if (edge.source === curador.id || edge.target === curador.id) {
                let neighborId = (edge.source === curador.id) ? 
                    edge.target : edge.source;
                let neighbor = nodes.find(n => n.id === neighborId);
                
                if (neighbor.infected && Math.random() < params.cureProbability) {
                    if (!newCures.includes(neighbor)) {
                        newCures.push(neighbor);

                        if (Math.random() < (params.curadorConversionProbability || 0.1)) {
                            neighbor.curadorActiveCycles = params.curadorCooldown || 5;
                            if (!curadores.includes(neighbor))
                                newCuradores.push(neighbor);
                        }
                    }
                }
            }
        });
    });

    newCures.forEach(node => {
        node.infected = false;
        node.mesh.material.color.copy(node.baseColor);
    });

    if (curadores.length < params.maxCuradores) {
        const spaceLeft = params.maxCuradores - curadores.length;
        curadores = curadores.concat(newCuradores.slice(0, spaceLeft));
    }
}

// -----------------------------------------------------

curadores.forEach(node => {
    if (node.curadorActiveCycles > 0) node.curadorActiveCycles--;
});

// -----------------------------------------------------

function maintainMinCuradores() {
    while (curadores.length < params.minCuradores) {
        const candidates = nodes.filter(
            n => !n.infected && !curadores.includes(n)
        );
        if (candidates.length === 0) break;

        const candidate = candidates[Math.floor(Math.random() * candidates.length)];
        candidate.curadorActiveCycles = params.curadorCooldown || 5;
        curadores.push(candidate);
        candidate.mesh.material.color.set(0x0077ff);
    }
}

// -----------------------------------------------------

function infectNode(node) {
    if (node.mesh && node.mesh.material) {
        node.mesh.material.color.set(0x664444);
        node.infected = true;
    }
}

// -----------------------------------------------------

function infectRandomNode() {
    const candidates = nodes.filter(n => !n.infected && !curadores.includes(n));
    if (candidates.length === 0) return;
    const node = candidates[Math.floor(Math.random() * candidates.length)];
    node.infected = true;
    node.mesh.material.color.set(0x886666);
}

// -----------------------------------------------------

function updateLinks() {
    const removalProbability = 0.1;
    const creationProbability = 0.05;
    const maxDistanceNewLink = 5;

    const maxTotalEdges = Math.floor(N * 3);

    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const hasEdge = new Set(
        edges.map(e => `${Math.min(e.source, e.target)}_${Math.max(e.source, e.target)}`)
    );

    const edgesToRemove = [];

    for (let i = edges.length - 1; i >= 0; i--) {
        const edge = edges[i];
        const s = nodeMap.get(edge.source);
        const t = nodeMap.get(edge.target);

        if ((s.infected !== t.infected) && Math.random() < removalProbability) {
            edgesToRemove.push(i);
        }
    }

    for (let i = edgesToRemove.length - 1; i >= 0; i--) {
        const idx = edgesToRemove[i];
        const edge = edges[idx];
        scene.remove(edge.line);
        hasEdge.delete(`${Math.min(edge.source, edge.target)}_${Math.max(edge.source, edge.target)}`);
        edges.splice(idx, 1);
    }

    let newEdgesCreated = 0;
    const maxNewEdgesPerCycle = 50;

    for (let i = 0; i < nodes.length &&
         newEdgesCreated < maxNewEdgesPerCycle &&
         edges.length < maxTotalEdges; i++
    ) {
        const A = nodes[i];
        if (A.infected) continue;

        for (let j = i + 1; j < nodes.length &&
             newEdgesCreated < maxNewEdgesPerCycle &&
             edges.length < maxTotalEdges; j++
        ) {
            const B = nodes[j];
            if (B.infected) continue;

            const key = `${Math.min(A.id, B.id)}_${Math.max(A.id, B.id)}`;
            if (hasEdge.has(key)) continue;

            const dist = A.position.distanceTo(B.position);

            if (dist < maxDistanceNewLink && Math.random() < creationProbability) {
                const material = new THREE.LineBasicMaterial({ color: getEdgeColor() });
                const points = [A.position.clone(), B.position.clone()];
                const geometry = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(geometry, material);
                scene.add(line);

                edges.push({ source: A.id, target: B.id, line });
                hasEdge.add(key);
                newEdgesCreated++;
            }
        }
    }
}

// -----------------------------------------------------

function getRandomNodeColor() {
    const hue = 45 + Math.random() * 25;  
    const sat = 70 + Math.random() * 15;
    const light = 50 + Math.random() * 20;
    return `hsl(${hue}, ${sat}%, ${light}%)`;
}

function getEdgeColor() {
    const baseHue = 55;  
    const saturation = 25 + Math.random() * 20;
    const lightness = 50 + Math.random() * 15;
    return new THREE.Color(`hsl(${baseHue}, ${saturation}%, ${lightness}%)`);
}

// -----------------------------------------------------

function updateEdgeColors() {
    edges.forEach(edge => {
        let s = nodes.find(n => n.id === edge.source);
        let t = nodes.find(n => n.id === edge.target);

        const colorS = s.mesh.material.color.clone();
        const colorT = t.mesh.material.color.clone();

        const blended = colorS.lerp(colorT, 0.5);
        edge.line.material.color.copy(blended);
    });
}

// -----------------------------------------------------

function updateMaxCuradores(time) {
    if (time - lastChangeTime > curadoresChangeInterval) {
        const maxStep = 10;
        let nextMax = params.maxCuradores +
            (Math.floor(Math.random() * (2 * maxStep + 1)) - maxStep);

        if (nextMax < params.minCuradores) nextMax = params.minCuradores;
        if (nextMax > params.maxCuradoresLimit) nextMax = params.maxCuradoresLimit;

        params.maxCuradores = nextMax;
        lastChangeTime = time;
    }
}

// -----------------------------------------------------

function applyOrganicMovement() {
    nodes.forEach(node => {
        let t = performance.now() * 0.001;
        let nx = noise.perlin3(node.position.x * 0.1, node.position.y * 0.1, t);
        let ny = noise.perlin3(node.position.y * 0.1, node.position.z * 0.1, t);
        let nz = noise.perlin3(node.position.z * 0.1, node.position.x * 0.1, t);

        node.velocity.add(new THREE.Vector3(nx, ny, nz).multiplyScalar(0.3));
    });
}

// -----------------------------------------------------

function createRadialGradientTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(
        size/2, size/5, size/20,
        size/2, size/2, size/2
    );
    
    gradient.addColorStop(1, '#000000');
    gradient.addColorStop(0, '#222222');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    return new THREE.CanvasTexture(canvas);
}

scene.background = createRadialGradientTexture();

function animateParticles(time) {
    const elapsed = time * 0.001;
    const positions = particleSystem.geometry.attributes.position.array;

    for (let i = 0; i < particleCount; i++) {
        positions[i * 3 + 1] = basePositions[i * 3 + 1] +
            Math.sin(elapsed + i) * 0.1;

        positions[i * 3] = basePositions[i * 3] +
            Math.cos(elapsed + i * 1.1) * 0.05;

        positions[i * 3 + 2] = basePositions[i * 3 + 2] +
            Math.sin(elapsed + i * 1.3) * 0.05;
    }
    particleSystem.geometry.attributes.position.needsUpdate = true;
}

// -----------------------------------------------------

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
