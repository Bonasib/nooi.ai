// The real .glb files of the light 3D view. A file used by several things is opened once and given back to the graphics card with the last of them.
import * as THREE from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; import { clone } from "three/addons/utils/SkeletonUtils.js"; import { glbInfo } from "@forge/motion-engine"; import { L } from "./i18n.ts";
/** More than this stops a phone's browser: the box stays and Blender draws the model. */
export const TOO_HEAVY = 2_000_000;
/** Why a model isn't shown, in the visitor's language. */
export const whyNot = (e: unknown) => { const m = (e as Error)?.message; return m === "not_glb" ? L("it isn't a .glb file", "ليس ملف ‎.glb") : m === "broken" ? L("the file is broken", "الملف تالف") : m === "outside" ? L("it points to other files — export it with everything embedded", "يشير إلى ملفات أخرى — صدّره بكل محتواه داخله") : m === "heavy" ? L("it is too heavy for this view; Blender draws it", "أثقل من هذا العرض؛ يرسمه Blender") : m === "gone" ? L("its file isn't on this device", "ملفه غير موجود على هذا الجهاز") : L("this view can't read its kind of data", "لا يقرأ هذا العرض نوع بياناته"); };
const each = (o: THREE.Object3D, f: (m: THREE.Mesh) => void) => o.traverse((x) => { if ((x as THREE.Mesh).geometry) f(x as THREE.Mesh); }), list = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m : [m]);
interface Model { scene: THREE.Object3D; triangles: number }
async function read(bytes: ArrayBuffer): Promise<Model> {
  const { triangles } = glbInfo(bytes); if (triangles > TOO_HEAVY) throw new Error("heavy"); const g = await new GLTFLoader().parseAsync(bytes, ""), scene = g.scene as THREE.Object3D;
  // as the Blender worker takes it (render_scene.py: Builder.glb): its own size and place, its first animation's first moment, none of its lights and cameras, both sides of every face
  if (g.animations[0]) { const m = new THREE.AnimationMixer(scene); m.clipAction(g.animations[0]).play(); m.update(0); } const away: THREE.Object3D[] = []; scene.traverse((x) => { if ((x as THREE.Light).isLight || (x as THREE.Camera).isCamera) away.push(x); }); for (const x of away) { for (const c of [...x.children]) x.parent!.attach(c); x.removeFromParent(); }
  let any = false; each(scene, (m) => { any ||= !!m.isMesh; for (const q of list(m.material)) q.side = THREE.DoubleSide; }); if (!any) { free(scene); throw new Error("broken"); } return { scene, triangles };
}
function free(o: THREE.Object3D) { each(o, (m) => { m.geometry.dispose(); for (const q of list(m.material)) { for (const v of Object.values(q)) if ((v as THREE.Texture | null)?.isTexture) { const t = v as THREE.Texture; t.dispose(); (t.source.data as { close?: () => void } | null)?.close?.(); } q.dispose(); } }); }
export class Models {
  private all = new Map<string, { uses: number; got: Promise<Model> }>(); constructor(private bytes: (src: string) => Promise<ArrayBuffer>) {}
  /** A copy to put in the scene (its shapes and materials are shared), and what gives it back — to be called once, also when it failed. */
  take(src: string): { got: Promise<Model>; drop: () => void } {
    let e = this.all.get(src); if (!e) { const mine = { uses: 0, got: this.bytes(src).then(read) }; this.all.set(src, (e = mine)); mine.got.catch(() => { if (this.all.get(src) === mine) this.all.delete(src); }); } const x = e; x.uses++;
    return { got: x.got.then((m) => ({ scene: clone(m.scene), triangles: m.triangles })), drop: () => { if (--x.uses > 0) return; if (this.all.get(src) === x) this.all.delete(src); x.got.then((m) => free(m.scene), () => {}); } };
  }
}
/** What a copy has of its own. */
export const freeCopy = (o: THREE.Object3D) => o.traverse((x) => (x as THREE.SkinnedMesh).skeleton?.dispose());
export const triangles = (g: THREE.BufferGeometry) => Math.floor((g.index?.count ?? g.attributes.position?.count ?? 0) / 3);
