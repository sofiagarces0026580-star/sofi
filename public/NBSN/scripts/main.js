import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.181.0/examples/jsm/controls/OrbitControls.js';
import { Usuario } from '../models/Usuario.js';
import { obtenerColorUsuario, colorConexion } from '../models/InteresesVisual.js';

import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/BokehPass.js';

//--------------------------------------------
// VARIABLES
//--------------------------------------------
const N = 200;
const radioEsfera = 50;

const umbralSimilitud = 0.65;
const maxConexionesPorUsuario = 3;

// Colores más evidentes ROSA + AZUL
const colorRosa = 0xff7adf;
const colorAzul = 0x7ad9ff;

//--------------------------------------------
// FUNCIONES
//--------------------------------------------
function puntoAleatorioEsfera(radio) {
  const u = Math.random();
  const v = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);

  return new THREE.Vector3(
    radio * Math.sin(phi) * Math.cos(theta),
    radio * Math.sin(phi) * Math.sin(theta),
    radio * Math.cos(phi)
  );
}

//--------------------------------------------
// CREACIÓN DE USUARIOS
//--------------------------------------------
const interesesPosibles = ['rosa', 'azul'];
let usuarios = new Map();

for (let i = 0; i < N; i++) {
  let user = new Usuario(i.toString());

  // Forzamos colores más visibles:
  const random = Math.random();
  if (random < 0.5) user.agregarInteres("rosa");
  else user.agregarInteres("azul");

  usuarios.set(user.id, user);
}

//--------------------------------------------
// CREAR CONEXIONES
//--------------------------------------------
usuarios.forEach(usuario => {
  let candidatos = [];

  usuarios.forEach(otroUsuario => {
    if (usuario.id == otroUsuario.id) return;

    let peso = usuario.calcularSimilitud(otroUsuario);
    if (peso > umbralSimilitud) candidatos.push({ id: otroUsuario.id, peso });
  });

  candidatos.sort((a,b)=>b.peso - a.peso);
  candidatos = candidatos.slice(0, maxConexionesPorUsuario);

  candidatos.forEach(c => usuario.agregarConexion(c.id, c.peso));
});

//--------------------------------------------
// ACTIVACIÓN
//--------------------------------------------
usuarios.forEach(u => u.activacion = Math.random() * 0.8 + 0.1);

//--------------------------------------------
// ESCENA
//--------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
camera.position.z = radioEsfera * 2;

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new BokehPass(scene, camera, {
  focus: 0.3,
  aperture: 0.02,
  maxblur: 0.15,
  width: window.innerWidth,
  height: window.innerHeight
}));

scene.add(new THREE.AmbientLight(0xffffff, 1.5));

const controls = new OrbitControls(camera, renderer.domElement);

//--------------------------------------------
// NODOS 3D
//--------------------------------------------
const geometry = new THREE.SphereGeometry(1.8, 16, 16);
const nodos3D = new Map();
const posiciones = new Map();

usuarios.forEach(usuario => {
  let pos = puntoAleatorioEsfera(radioEsfera);
  posiciones.set(usuario.id, pos);

  const isRosa = usuario.intereses.has("rosa");
  const color = isRosa ? colorRosa : colorAzul;

  const material = new THREE.MeshStandardMaterial({
    color,
    emissive: 0x000000
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(pos);

  mesh.userData.colorBase = new THREE.Color(color);

  scene.add(mesh);
  nodos3D.set(usuario.id, mesh);
});

//--------------------------------------------
// LÍNEAS
//--------------------------------------------
const lineasConexiones = new Map();

usuarios.forEach(usuario => {
  usuario.conexiones.forEach((peso, idConectado) => {
    const color = usuario.intereses.has("rosa") ? colorRosa : colorAzul;

    const pts = [
      posiciones.get(usuario.id),
      posiciones.get(idConectado)
    ];

    const geo = new THREE.BufferGeometry().setFromPoints(pts);

    const linea = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color, linewidth: 2 })
    );

    linea.userData.connectionID = `${usuario.id}-${idConectado}`;

    scene.add(linea);
    lineasConexiones.set(linea.userData.connectionID, linea);
  });
});

//--------------------------------------------
// MOUSE 3D
//--------------------------------------------
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const mouse3D = new THREE.Vector3();

renderer.domElement.addEventListener('mousemove', event => {
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  mouse3D.copy(
    raycaster.ray.origin.clone().add(
      raycaster.ray.direction.clone().multiplyScalar(40)
    )
  );
});

//--------------------------------------------
// SEGUIMIENTO SUAVE (optimizado)
//--------------------------------------------
function atraerNodos() {
  nodos3D.forEach((mesh, id) => {
    const dist = mesh.position.distanceTo(mouse3D);

    // nodos cerca → siguen más rápido
    if (dist < 25) {
      mesh.position.lerp(mouse3D, 0.12);
    }
    // nodos lejos → movimiento MUY suave
    else {
      mesh.position.lerp(mesh.position.clone().add(mouse3D).multiplyScalar(0.5), 0.015);
    }

    posiciones.set(id, mesh.position.clone());
  });

  // actualizar líneas
  lineasConexiones.forEach(linea => {
    const [a, b] = linea.userData.connectionID.split('-');
    linea.geometry.setFromPoints([posiciones.get(a), posiciones.get(b)]);
    linea.geometry.attributes.position.needsUpdate = true;
  });
}

//--------------------------------------------
// ANIMATE
//--------------------------------------------
function animate(time) {
  requestAnimationFrame(animate);

  atraerNodos();

  controls.update();
  composer.render(scene, camera);
}

animate();



