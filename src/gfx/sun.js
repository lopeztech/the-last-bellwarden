// OWNER: graphics. The key light. Uses three's built-in two-cascade "SunLight" shader path (MIT, three.js) with our own cascade fitting:
// a sharp near cascade around the action and a broad one for the vista, both snapped to whole texels so edges never crawl.
import * as THREE from 'three';
const _m = new THREE.Matrix4(),
  _inv = new THREE.Matrix4(),
  _d = new THREE.Vector3(),
  _up = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _f = new THREE.Vector3();
const _bs = new THREE.Sphere(),
  _e = new THREE.Vector3(),
  _vm = new THREE.Matrix4();
/** cascade culling that also drops casters too small to matter, and those whose shadow cannot reach what the camera sees */
class CasterFrustum extends THREE.Frustum {
  constructor(min, near) {
    super();
    this.min = min;
    this.near = near;
    this.view = new THREE.Frustum();
    this.L = new THREE.Vector3();
  }
  intersectsObject(o) {
    if (!this.near && o.isSkinnedMesh) return false;
    const b =
      o.boundingSphere !== undefined
        ? (o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere))
        : (o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere));
    _bs.copy(b).applyMatrix4(o.matrixWorld);
    if (_bs.radius < this.min || !this.intersectsSphere(_bs)) return false;
    if (this.near) {
      _e.copy(_bs.center).addScaledVector(this.L, -45);
      for (const p of this.view.planes)
        if (p.distanceToPoint(_bs.center) < -_bs.radius && p.distanceToPoint(_e) < -_bs.radius) return false;
    }
    return true;
  }
}
class SunShadow extends THREE.LightShadow {
  constructor() {
    super(new THREE.OrthographicCamera(-5, 5, 5, -5, 0.5, 500));
    this.isSunLightShadow = true;
    this._viewportCount = 2;
    this._frameExtents.set(2, 1);
    this._cams = [new THREE.OrthographicCamera(), new THREE.OrthographicCamera()];
    this._mats = [new THREE.Matrix4(), new THREE.Matrix4()];
    this._fr = [new CasterFrustum(0.25, true), new CasterFrustum(2.2, false)];
    this._cascadeData = [new THREE.Vector4(), new THREE.Vector4()];
    this._viewports = [new THREE.Vector4(), new THREE.Vector4()];
    this.split = 26;
    this.far = 120;
    this.depth = 140;
    this.focus = null;
    this.bias = -0.0006;
    this.normalBias = 0.035;
    this.radius = 1.7;
  }
  /** 1 while the far cascade is being kept from an earlier frame, 2 when both are drawn. Read by the shadow pass before updateMatrices. */
  getViewportCount() {
    return this._faces ?? 2;
  }
  /** Called before each frame. The vista cascade is centred on the camera and holds only big scenery, so it is redrawn after moving a few units, not every frame. */
  plan(view, sunDir, tier) {
    this._fr[0].min = tier.casterMin;
    this._fr[1].min = tier.farMin ?? 2.2;
    const step = tier.farStep ?? 7;
    this.split = tier.split;
    const c = _c.setFromMatrixPosition(view.matrixWorld),
      F = (this._far ??= { c: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), n: 0, w: 0 });
    F.n++;
    const turned = F.d.distanceToSquared(sunDir); // while the hour changes the sun creeps, and far shadows may lag a little behind it
    const redraw =
      !this.map ||
      F.w !== this.mapSize.x ||
      F.c.distanceToSquared(c) > step * step ||
      turned > 0.02 ||
      (turned > 1e-5 && F.n > 24) ||
      F.n > 600;
    if (redraw) {
      F.c.copy(c);
      F.d.copy(sunDir);
      F.w = this.mapSize.x;
      F.n = 0;
    }
    this._faces = redraw ? 2 : 1;
    this._redraw = redraw;
  }
  invalidate() {
    this._far = null;
  }
  getCamera(i = 0) {
    return this._cams[i];
  }
  getMatrix(i = 0) {
    return this._mats[i];
  }
  getFrustum(i = 0) {
    return this._fr[i];
  }
  updateMatrices(light, view) {
    if (!view) return;
    const ins = 4 / this.mapSize.x;
    for (let i = 0; i < 2; i++) this._viewports[i].set(i + ins, ins, 1 - 2 * ins, 1 - 2 * ins);
    const res = this.mapSize.x * (1 - 2 * ins);
    _d.copy(light.position).normalize();
    _up.set(0, 1, 0);
    if (Math.abs(_d.y) > 0.99) _up.set(0, 0, 1);
    _m.lookAt(_d, _o.set(0, 0, 0), _up);
    _inv.copy(_m).transpose();
    _f.set(0, 0, -1).transformDirection(view.matrixWorld);
    const tan = view.isPerspectiveCamera ? Math.tan((view.fov * Math.PI) / 360) / view.zoom : 0.5,
      k = 1 + tan * tan * (1 + (view.aspect || 1) ** 2);
    let split = this.split;
    if (this.focus) {
      const dist = this.focus.distanceTo(_c.setFromMatrixPosition(view.matrixWorld));
      if (dist + 8 > split) split = Math.min(60, Math.ceil((dist + 8) / 8) * 8);
    }
    const all = this._redraw !== false;
    this._faces = 2;
    if (this.map) {
      this.map.scissorTest = !all;
      this.map.scissor.set(0, 0, this.mapSize.x, this.mapSize.y);
    }
    const nf = this._fr[0];
    nf.L.copy(_d);
    nf.view.setFromProjectionMatrix(_vm.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    for (let i = 0; i < 2; i++) {
      const far = i ? this.far : split,
        near = i ? split * 0.9 : 0;
      this._cascadeData[i].set(i ? near : -1e10, far, far - (far - near) * 0.12, 0);
      if (i && !all) continue;
      // near: smallest sphere through the slice corners, on the view axis. far: a sphere round the camera
      const z = i ? 0 : Math.min(far, (far / 2) * k),
        r = i ? far * 1.12 : Math.sqrt((far - z) ** 2 + far * far * (k - 1)) * 1.01,
        tx = (2 * r) / res;
      _c.setFromMatrixPosition(view.matrixWorld).addScaledVector(_f, z).applyMatrix4(_inv);
      _c.x = Math.round(_c.x / tx) * tx;
      _c.y = Math.round(_c.y / tx) * tx;
      _c.z = Math.round(_c.z) + r + this.depth;
      _c.applyMatrix4(_m);
      const cam = this._cams[i];
      cam.position.copy(_c);
      cam.quaternion.setFromRotationMatrix(_m);
      cam.left = cam.bottom = -r;
      cam.right = cam.top = r;
      cam.near = 1;
      cam.far = this.depth + 2 * r + 40;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      this._updateMatrix(cam, this._mats[i], this._fr[i], this._viewports[i]);
    }
  }
}
export class Sun extends THREE.Light {
  constructor(color, intensity) {
    super(color, intensity);
    this.isSunLight = true;
    this.type = 'SunLight';
    this.position.set(0, 1, 0);
    this.shadow = new SunShadow();
    this.castShadow = true;
  }
  dispose() {
    super.dispose?.();
    this.shadow.dispose();
  }
}
