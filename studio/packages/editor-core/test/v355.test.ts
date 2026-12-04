// v355: studio lighting (rigs, set-ups, colour temperature, animations) and projects to / from other editors
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LIGHT_SETUPS, LIGHT_TYPES, MAX_LIGHTS, addAssetClip, addTrack, animGain, buildProject, detectTimeline, emptyProject, fromCapCut, fromEDL, importTimeline,
  compile, fpsRational, exportFrame, CINE_CODECS, kelvinHex, newLight, parseXML, rigAt, rigUsed, sameName, setupRig, spineOf, textClip, toEDL, toFCPXML, toOTIO, toXMEML, duration, addClip,
} from "../src";
import type { Asset, MediaClip, Project } from "../src";

const vid = (id: string, name: string, d = 20): Asset => ({ id, kind: "video", name, src: "local:" + id, mime: "video/mp4", w: 1920, h: 1080, duration: d, hasAudio: true, createdAt: 0 });
function edit(): Project {   // two shots on V1 (the second at 2×), a logo over the first, a title, music under all, a marker
  const p = emptyProject(); p.name = "Trip & friends"; p.fps = 30; p.export.fps = 30; p.assets.a = vid("a", "beach"); p.assets.b = vid("b", "city.mov");
  p.assets.m = { id: "m", kind: "audio", name: "song", src: "local:m", mime: "audio/mpeg", duration: 60, createdAt: 0 };
  p.assets.l = { id: "l", kind: "image", name: "logo", src: "local:l", mime: "image/png", w: 400, h: 400, createdAt: 0 };
  const v1 = spineOf(p)!; const a = addAssetClip(p, p.assets.a, 0, v1.id) as MediaClip; a.in = 1; a.dur = 4;
  const b = addAssetClip(p, p.assets.b, 4, v1.id) as MediaClip; b.in = 2; b.speed = 2; b.dur = 3;
  const v2 = addTrack(p, "video", p.tracks.indexOf(v1)); const l = addAssetClip(p, p.assets.l, 1, v2.id) as MediaClip; l.dur = 2;
  const at = p.tracks.find((t) => t.kind === "audio")!; const m = addAssetClip(p, p.assets.m, 0, at.id) as MediaClip; m.dur = 7; m.volume = 0.5;
  addClip(p, textClip("Hello Riyadh", 0.5, { dur: 2 }), p.tracks.find((t) => t.kind === "text")!.id);
  p.markers.push({ id: "k", t: 4, name: "City", color: "#fff" }); return p;
}
const xmllint = spawnSync("xmllint", ["--version"]).status === 0;
const wellFormed = (xml: string) => { const d = mkdtempSync(join(tmpdir(), "v355-")), f = join(d, "x.xml"); writeFileSync(f, xml); const r = spawnSync("xmllint", ["--noout", f], { encoding: "utf8" }); return r.status === 0 ? "" : r.stderr; };
const picClips = (p: Project) => p.tracks.filter((t) => t.kind === "video").flatMap((t) => t.clips) as MediaClip[];
const named = (p: Project, n: string) => picClips(p).concat(p.tracks.filter((t) => t.kind === "audio").flatMap((t) => t.clips) as MediaClip[]).find((c) => p.assets[c.asset].name.startsWith(n))!;

describe("v355 studio lighting", () => {
  it("types, set-ups and colour temperature", () => {
    expect(LIGHT_TYPES.length).toBe(15); expect(LIGHT_SETUPS.length).toBeGreaterThanOrEqual(20);
    for (const s of LIGHT_SETUPS) { const r = setupRig(s.id)!; expect(r.lights.length).toBeGreaterThan(0); expect(r.lights.length).toBeLessThanOrEqual(MAX_LIGHTS); expect(r.setup).toBe(s.id); }
    expect(kelvinHex(6600).slice(0, 5)).toBe("#ffff"); const warm = kelvinHex(2000), cool = kelvinHex(10000);
    expect(parseInt(warm.slice(5), 16)).toBeLessThan(parseInt(warm.slice(1, 3), 16)); expect(parseInt(cool.slice(5), 16)).toBeGreaterThan(parseInt(cool.slice(1, 3), 16));
  });
  it("the uniforms: positions flipped for GL, gain from the animation, at most six lights", () => {
    const r = setupRig("threePoint")!; const d = rigAt(r, 0)!; expect(d.n).toBe(3); expect(d.A[1]).toBeCloseTo(1 - r.lights[0].y); expect(d.C[0]).toBe(0);
    expect(rigAt({ ...r, on: false }, 0)).toBeNull(); expect(rigAt(null, 0)).toBeNull(); expect(rigUsed(r)).toBe(true);
    const many = { ...r, lights: Array.from({ length: 9 }, () => newLight("softbox")) }; expect(rigAt(many, 0)!.n).toBe(MAX_LIGHTS);
    // animations are the same for the same time (preview = export) and move over time
    expect(animGain("flicker", 1.234)).toBe(animGain("flicker", 1.234)); const g = [0, 0.1, 0.2, 0.3, 0.4].map((t) => animGain("flicker", t)); expect(new Set(g).size).toBeGreaterThan(2);
    const pol = Array.from({ length: 20 }, (_, i) => animGain("police", i / 20)), pol2 = Array.from({ length: 20 }, (_, i) => animGain("police", i / 20, -1));
    pol.forEach((v, i) => expect(v > 0.5 && pol2[i] > 0.5).toBe(false));   // red and blue never on together
    expect(animGain("none", 3)).toBe(1);
  });
});

describe("v355 interchange", () => {
  it("reads XML (attributes, entities, CDATA, self-closing)", () => {
    const x = parseXML(`<?xml version="1.0"?><!DOCTYPE x><a k="1 &amp; 2"><b/><c>t&lt;x&gt; <![CDATA[<raw>]]></c><!-- no --></a>`);
    expect(x.name).toBe("a"); expect(x.attrs.k).toBe("1 & 2"); expect(x.kids.map((k) => k.name)).toEqual(["b", "c"]); expect(x.kids[1].text).toBe("t<x> <raw>");
  });
  it("detects each editor's file", () => {
    expect(detectTimeline("a.fcpxml", toFCPXML(edit()))).toBe("fcpxml"); expect(detectTimeline("a.xml", toXMEML(edit()))).toBe("xmeml");
    expect(detectTimeline("a.otio", toOTIO(edit()))).toBe("otio"); expect(detectTimeline("a.edl", toEDL(edit()))).toBe("edl");
    expect(detectTimeline("draft_content.json", JSON.stringify({ materials: {}, tracks: [{ segments: [{ target_timerange: {} }] }] }))).toBe("capcut");
    expect(() => importTimeline("x.txt", "hello")).toThrow();
  });
  for (const [k, out, name] of [["FCPXML", toFCPXML, "x.fcpxml"], ["Premiere XML", toXMEML, "x.xml"], ["OTIO", toOTIO, "x.otio"]] as const) {
    it(`${k}: out and back in keeps the cuts, speed, layers, sound and markers`, () => {
      const src = edit(); const text = out(src); if (k !== "OTIO" && xmllint) expect(wellFormed(text)).toBe("");
      const imp = importTimeline(name, text); const lib = Object.values(src.assets);
      const r = buildProject(imp, (m) => lib.find((a) => sameName(a.name, m.name)) || null); const p = r.project;
      expect(r.offline.length).toBe(0); expect(p.width).toBe(1920); expect(p.fps).toBe(30);
      const a = named(p, "beach"), b = named(p, "city"), l = named(p, "logo"), m = named(p, "song");
      expect(a.start).toBeCloseTo(0, 2); expect(a.dur).toBeCloseTo(4, 2); expect(a.in).toBeCloseTo(1, 2);
      expect(b.start).toBeCloseTo(4, 2); expect(b.dur).toBeCloseTo(3, 2); expect(b.speed).toBeCloseTo(2, 2); expect(b.in).toBeCloseTo(2, 2);
      expect(l.start).toBeCloseTo(1, 2); expect(l.dur).toBeCloseTo(2, 2);
      // the logo is on a picture track above the main one
      const ti = (c: MediaClip) => p.tracks.findIndex((t) => t.clips.includes(c)); expect(ti(l)).toBeLessThan(ti(a)); expect(p.tracks[ti(m)].kind).toBe("audio");
      expect(m.dur).toBeCloseTo(7, 2); expect(m.volume).toBeCloseTo(0.5, 2);
      expect(p.markers.map((x) => Math.round(x.t))).toContain(4); expect(duration(p)).toBeCloseTo(7, 1);
      if (k !== "FCPXML") expect(p.tracks.flatMap((t) => t.clips).some((c) => c.type === "text" && c.text === "Hello Riyadh")).toBe(true);
      // no sound twice: the beach clip's sound comes with its picture, not again on a sound track
      expect(p.tracks.filter((t) => t.kind === "audio").flatMap((t) => t.clips).filter((c) => (c as MediaClip).asset === a.asset).length).toBe(0);
    });
  }
  it("EDL: events, names, speed, the hour offset and missing media come in offline", () => {
    const e = ["TITLE: Cut 3", "FCM: NON-DROP FRAME", "", "001  AX       AA/V  C        00:00:01:00 00:00:05:00 01:00:00:00 01:00:04:00", "* FROM CLIP NAME: beach.mp4", "",
      "002  AX       V     C        00:00:02:00 00:00:08:00 01:00:04:00 01:00:07:00", "M2   AX       060.0                00:00:02:00", "* FROM CLIP NAME: city.mov", "* LOC: 01:00:04:00 GREEN City"].join("\n");
    const imp = fromEDL(e, 30); const r = buildProject(imp); const p = r.project;
    expect(imp.name).toBe("Cut 3"); expect(r.offline.map((a) => a.name).sort()).toEqual(["beach.mp4", "city.mov"]); expect(r.offline[0].src).toBe("");
    const v = picClips(p).sort((a, b) => a.start - b.start); expect(v[0].start).toBeCloseTo(0); expect(v[0].dur).toBeCloseTo(4); expect(v[0].in).toBeCloseTo(1);
    expect(v[1].start).toBeCloseTo(4); expect(v[1].speed).toBeCloseTo(2); expect(p.markers[0].t).toBeCloseTo(4);
  });
  it("CapCut drafts: canvas, clips, speed, text and sound", () => {
    const d = { canvas_config: { width: 1080, height: 1920 }, fps: 30, materials: {
      videos: [{ id: "v1", path: "/Users/me/Movies/beach.mp4", material_name: "beach.mp4", type: "video", duration: 9e6, width: 1080, height: 1920 }, { id: "p1", path: "C:\\pics\\logo.png", type: "photo", duration: 1e7 }],
      audios: [{ id: "a1", path: "/music/song.mp3", name: "song.mp3", duration: 6e7 }], texts: [{ id: "t1", content: JSON.stringify({ text: "مرحبا" }) }], speeds: [{ id: "s1", speed: 2 }] },
      tracks: [{ type: "video", segments: [{ material_id: "v1", source_timerange: { start: 1e6, duration: 4e6 }, target_timerange: { start: 0, duration: 2e6 }, extra_material_refs: ["s1"], volume: 0.8 }] },
        { type: "video", segments: [{ material_id: "p1", source_timerange: { start: 0, duration: 2e6 }, target_timerange: { start: 5e5, duration: 1e6 } }] },
        { type: "audio", segments: [{ material_id: "a1", source_timerange: { start: 0, duration: 2e6 }, target_timerange: { start: 0, duration: 2e6 }, volume: 0.5 }] },
        { type: "text", segments: [{ material_id: "t1", target_timerange: { start: 0, duration: 1.5e6 } }] }] };
    const r = buildProject(fromCapCut(d)); const p = r.project; expect(p.width).toBe(1080); expect(p.height).toBe(1920);
    const v = named(p, "beach"); expect(v.speed).toBe(2); expect(v.in).toBeCloseTo(1); expect(v.dur).toBeCloseTo(2); expect(v.volume).toBeCloseTo(0.8);
    expect(p.assets[named(p, "logo").asset].kind).toBe("image"); expect(named(p, "song").volume).toBeCloseTo(0.5);
    expect(p.tracks.flatMap((t) => t.clips).find((c) => c.type === "text")).toMatchObject({ text: "مرحبا" });
  });
  it("Final Cut's own shapes: clip › video, a connected title, a secondary storyline, NTSC times", () => {
    const x = `<fcpxml version="1.11"><resources><format id="r1" frameDuration="1001/30000s" width="3840" height="2160"/>
      <asset id="r2" name="A001" start="0s" duration="600600/30000s" hasVideo="1" hasAudio="1" format="r1"><media-rep kind="original-media" src="file:///Volumes/SSD/A001_C002.mov"/></asset>
      <asset id="r3" name="B" start="3600s" duration="300s" hasVideo="1" format="r1" src="file:///Volumes/SSD/B%20roll.mp4"/><effect id="r9" name="Basic Title"/></resources>
      <library><event><project name="Doc"><sequence format="r1"><spine>
        <clip name="A" offset="0s" duration="150150/30000s" start="30030/30000s"><video ref="r2" offset="0s" start="0s" duration="600600/30000s"/>
          <title ref="r9" lane="1" offset="60060/30000s" duration="60060/30000s" start="30030/30000s"><text><text-style ref="ts1">Chapter 1</text-style></text></title>
          <spine lane="2" offset="30030/30000s"><asset-clip ref="r3" offset="0s" duration="30030/30000s" start="3601s"/><asset-clip ref="r3" offset="30030/30000s" duration="30030/30000s" start="3610s"/></spine></clip>
        <transition offset="120120/30000s" duration="30030/30000s"/>
        <asset-clip ref="r3" offset="150150/30000s" duration="90090/30000s" start="3620s"/>
      </spine></sequence></project></event></library></fcpxml>`;
    const imp = importTimeline("doc.fcpxml", x); const p = buildProject(imp).project; expect(p.width).toBe(3840); expect(p.fps).toBeCloseTo(29.97, 2);
    const a = named(p, "A001"); expect(a.start).toBeCloseTo(0, 3); expect(a.in).toBeCloseTo(1.001, 3); expect(a.dur).toBeCloseTo(5.005, 3);
    const title = p.tracks.flatMap((t) => t.clips).find((c) => c.type === "text")!; expect(title).toMatchObject({ text: "Chapter 1" }); expect(title.start).toBeCloseTo(1.001, 3);
    const bs = picClips(p).filter((c) => p.assets[c.asset].name === "B roll.mp4").sort((u, v) => u.start - v.start); expect(bs.length).toBe(3);
    expect(bs[0].start).toBeCloseTo(0, 3); expect(bs[0].in).toBeCloseTo(1, 3); expect(bs[1].start).toBeCloseTo(1.001, 3); expect(bs[2].start).toBeCloseTo(5.005, 3); expect(bs[2].in).toBeCloseTo(20, 3);
    expect(imp.notes.join(" ")).toMatch(/transitions/);
  });
  it("Premiere's transitions (start / end −1) and NTSC rates", () => {
    const f = `<file id="file-1"><name>a.mp4</name><pathurl>file://localhost/C%3a/a.mp4</pathurl><rate><timebase>30</timebase><ntsc>TRUE</ntsc></rate><duration>900</duration><media><video/><audio/></media></file>`;
    const x = `<xmeml version="5"><sequence><name>S</name><rate><timebase>30</timebase><ntsc>TRUE</ntsc></rate><media><video><format><samplecharacteristics><width>1080</width><height>1920</height></samplecharacteristics></format><track>
      <clipitem id="c1"><name>a</name><start>0</start><end>-1</end><in>0</in><out>150</out>${f}</clipitem><transitionitem><start>135</start><end>165</end></transitionitem>
      <clipitem id="c2"><name>a</name><start>-1</start><end>300</end><in>300</in><out>450</out><file id="file-1"/></clipitem></track></video><audio><track>
      <clipitem id="c3"><start>0</start><end>150</end><in>0</in><out>150</out><file id="file-1"/></clipitem></track></audio></media></sequence></xmeml>`;
    const p = buildProject(importTimeline("s.xml", x)).project; const v = picClips(p).sort((a, b) => a.start - b.start);
    expect(p.height).toBe(1920); expect(v.length).toBe(2); expect(v[0].dur).toBeCloseTo(150 / 29.97, 2); expect(v[1].start).toBeCloseTo(150 / 29.97, 2); expect(v[1].in).toBeCloseTo(315 / 29.97, 2);
    expect(p.tracks.filter((t) => t.kind === "audio").flatMap((t) => t.clips).length).toBe(0);
  });
  it("names match whatever the folder, case or extension", () => {
    expect(sameName("file:///Volumes/A/Beach%20Day.MOV", "beach day.mp4")).toBe(true); expect(sameName("C:\\x\\a.mov", "b.mov")).toBe(false);
  });
});

describe("v355 cinema delivery", () => {
  it("codecs, 1000/1001 rates and cinema frames reach FFmpeg", () => {
    const p = edit(); const media = { a: "/m/a.mp4", b: "/m/b.mov", m: "/m/m.mp3", l: "/m/l.png" };
    const c = compile({ project: p, media, texts: {}, luts: {}, out: "/o/x.mov", format: "mov", width: 2048, height: 858, fps: 23.976, codec: "prores422hq" });
    const a = c.args.join(" "); expect(a).toContain("prores_ks -profile:v 3"); expect(a).toContain("-r 24000/1001"); expect(a).toContain("s=2048x858"); expect(a).not.toContain("N/23.976");
    expect(compile({ project: p, media, texts: {}, luts: {}, out: "/o/x.mp4", format: "mp4", width: 3840, height: 2160, fps: 25, codec: "hevc10" }).args.join(" ")).toContain("yuv420p10le");
    expect(compile({ project: p, media, texts: {}, luts: {}, out: "/o/x.mov", format: "mov", width: 1920, height: 1080, fps: 30, codec: "dnxhrhq" }).args.join(" ")).toContain("dnxhr_hq");
    expect(fpsRational(29.97)).toBe("30000/1001"); expect(fpsRational(59.94)).toBe("60000/1001"); expect(fpsRational(25)).toBe("25");
    expect(exportFrame(p, { res: "1080p", size: [4096, 1716] })).toEqual({ w: 4096, h: 1716 }); expect(exportFrame(p, { res: "1080p" })).toEqual({ w: 1920, h: 1080 });
    expect(CINE_CODECS.find((x) => x.id === "png")!.where).toBe("device");
  });
});
