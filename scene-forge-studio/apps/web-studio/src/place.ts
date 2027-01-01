// Where things stand: above what fills the picture and under everything else; and the shape an engine makes that is nearest to a film's.
import { ground } from "@forge/motion-engine"; import type { Composition } from "@forge/contracts";
export const overGround = (c: Composition): number => { let i = 0; while (i < c.layers.length && ground(c.layers[i]!, c)) i++; return i; };
export const nearestShape = (w: number, h: number): string => ([["16:9", 16 / 9], ["9:16", 9 / 16], ["1:1", 1], ["4:5", 0.8]] as const).reduce((a, b) => (Math.abs(Math.log(b[1] / (w / h))) < Math.abs(Math.log(a[1] / (w / h))) ? b : a))[0];
