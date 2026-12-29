// Most of an island never moves, yet three.js rebuilds every object's matrices from scratch on every frame. OWNER: core.
// This keeps its rules and results, and only does the arithmetic for objects that moved, or whose parent did.
import * as THREE from 'three';
const P = THREE.Object3D.prototype;
/** what the object looked like when its matrix was last built */
function moved(o) {
  const p = o.position, q = o.quaternion, s = o.scale; let k = o._still; if (!k) { k = o._still = new Float64Array(10); k[0] = NaN; }
  if (k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === q.x && k[4] === q.y && k[5] === q.z && k[6] === q.w && k[7] === s.x && k[8] === s.y && k[9] === s.z && !o.pivot) return false;
  k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = q.x; k[4] = q.y; k[5] = q.z; k[6] = q.w; k[7] = s.x; k[8] = s.y; k[9] = s.z; return true;
}
/** _ver counts changes to matrixWorld. A child remembers which parent, and which count, its own was built from. */
function refresh(o, force) {
  if (o.matrixAutoUpdate && moved(o)) o.updateMatrix(); const p = o.parent;
  if (!(o.matrixWorldNeedsUpdate || force || o._from !== p || (p !== null && o._fromVer !== p._ver))) return false;
  if (o.matrixWorldAutoUpdate === true) { if (p === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix); }
  o._from = p; o._fromVer = p === null ? 0 : p._ver; o._ver = (o._ver ?? 0) + 1; o.matrixWorldNeedsUpdate = false; return true;
}
P._ver = 0; P._from = undefined; P._fromVer = -1; P._still = null;
P.updateMatrixWorld = function (force) { if (refresh(this, force)) force = true; const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force); };
P.updateWorldMatrix = function (up, down, force = false) {
  if (up === true && this.parent !== null) this.parent.updateWorldMatrix(true, false); if (refresh(this, force)) force = true;
  if (down === true) { const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateWorldMatrix(false, true, force); }
};
