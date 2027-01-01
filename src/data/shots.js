// Camera positions shared by a scene and the one that follows it, so nothing jumps between the two.
/** Bram and Pell on the path, the morning after. at: where Bram stands */
export const afterShot = at => ({
  pos: at.clone().set(at.x - 2.6, at.y + 1.9, at.z - 3.6),
  look: at.clone().set(at.x + 0.7, at.y + 0.95, at.z - 0.2),
  fov: 42,
});
