// Entity list for a zone. OWNER of this small base: core. Concrete kinds live in world/kinds.js (field team).
export class Entities {
  constructor(zone) {
    this.zone = zone;
    this.list = [];
  }
  /** e: {id?, pos:Vector3, radius, root?:Object3D, update?(dt), prompt?:'Open', canInteract?():bool, interact?(), onHit?({dir,kind:'sword'|'pound'|'bomb'}), onStomp?(player)->bool, dispose?()} */
  add(e) {
    this.list.push(e);
    if (e.root && !e.root.parent) this.zone.root.add(e.root);
    return e;
  }
  remove(e) {
    const i = this.list.indexOf(e);
    if (i >= 0) this.list.splice(i, 1);
    e.root?.removeFromParent();
    e.dispose?.();
    e.removed = true;
  }
  get(id) {
    return this.list.find(e => e.id === id);
  }
  update(dt) {
    for (const e of [...this.list]) if (!e.removed) e.update?.(dt);
  }
  /** nearest entity offering an interaction */
  focus(p) {
    let b = null,
      bd = 1e9;
    for (const e of this.list) {
      if (!e.interact || (e.canInteract && !e.canInteract())) continue;
      const d = e.pos.distanceTo(p);
      if (d < (e.radius ?? 1) + 1.6 && d < bd) {
        b = e;
        bd = d;
      }
    }
    return b;
  }
  /** everything within r of p that can be hit */
  hit(p, r, info) {
    let n = 0;
    for (const e of [...this.list])
      if (e.onHit && e.pos.distanceTo(p) < r + (e.radius ?? 0.5)) {
        if (e.onHit(info) !== false) n++;
      }
    return n;
  }
}
