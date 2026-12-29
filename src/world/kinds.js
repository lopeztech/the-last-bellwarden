// OWNER: field team. Factories for everything placed in the world. Call them inside zone.build(); each returns the entity after zone.entities.add().
// The code lives in actors/field/*. This file is the contract:
//
//  POSITIONS. Unless noted, pos is the centre of the object's base, standing on the ground. yaw 0 faces +Z.
//  chest{id,pos,yaw,big,contents,hidden}          contents: [{item|gear|chime|ability, n}|{glints:n}]. entity.reveal() for hidden ones. Solid, about 1.7 wide.
//  npc{id,pos,yaw,actor,actorOpts,name,idle,wander}   entity.moveTo(pos,yaw), entity.hidden=true with root.visible=false to put away
//  glint{pos}                                     pos is where it FLOATS: put it about 0.9 above the ground. Collected ones stay collected (persist:false to refill)
//  glintTrail{points,n,arc}                       arc lifts the middle; .left counts what remains
//  spring{pos,power=20,dir}                       feet reach pos.y + 1 + power^2/59: 16 -> 5.3, 20 -> 7.8, 24 -> 10.8, 28 -> 14.3 units. dir tilts it (horizontal reach = roughly 2*v_up/31 * v_side)
//  platform{size|root,path,period,phase,rotate,pause}  path points = centre of the TOP surface. period = there and back, or one lap if the path closes on itself. entity.active=false stops it
//  crumble{pos,size}                              pos = centre of the TOP surface
//  enemy{id,pos,encounter,actor,roam,arena,respawn,stomp?,sight?,speed?}   needs open ground; it will not step off ledges
//  breakable{pos,kind,drop}                       drop {glints:n}|{item}; omitted = a small random one
//  sign{pos,yaw,text}                             text string or array of pages
//  savePoint{id,pos,yaw,spawn}                    needs about 3 units of room; walk up from either side of its facing
//  plate{id,pos,needs,sticky,onChange(down,{restored}),size=1}   2x2, flush with the floor (rises .15)
//  pushBlock{id,pos,size=2,cell=2,canMove}        entity.reset()
//  torch{id,pos,yaw,lit,onLight(on,{restored}),mount:'floor'|'wall',color:'warm'|'cyan',light}   floor braziers are 1.5 tall, flame to 2.6. Uses the shared light pool
//  crystalSwitch{id,pos,on,onHit(on,{restored})}  2.1 tall. entity.set(on,silent)
//  door{id,pos,yaw,kind,locked,open,persist,frame}    a full 4 x 4 x 1 wall tile, frame included, centred on pos. entity.setOpen(bool,{silent})
//  trigger{id,pos,size,yaw,once,when,onEnter,onExit}  pos = centre of the box
//  shard{id,pos,onGet} feather{id,pos}            pos = centre of the floating thing, about 1.3 above the ground
//  updraft{pos,radius,height}                     only lifts an open Windbell, up to pos.y+height
//  spikes{pos,yaw,period,phase,size=4}            up for the last 40% of each period, half a second of warning. period 0 = always up
//  blockHit{id,pos,contents}                      pos = centre; hang it so pos.y-.7 is 3 to 4.4 above the floor
//
//  ALSO: lightPool(zone).add({pos,color,intensity,range,flicker,on}) shares the pooled point lights (two live at once, nearest win) with torches. Do not create PointLights of your own.
export { chest, glint, glintTrail, breakable, shard, feather, blockHit } from '../actors/field/pickups.js';
export { spring, platform, crumble, spikes, updraft } from '../actors/field/movers.js';
export { plate, pushBlock, torch, crystalSwitch, door, trigger } from '../actors/field/puzzle.js';
export { npc, sign, savePoint } from '../actors/field/people.js';
export { enemy } from '../actors/field/enemy.js';
import { sys, dropGlints } from '../actors/field/common.js';
export const lightPool = zone => sys(zone).lights;
export { dropGlints };
