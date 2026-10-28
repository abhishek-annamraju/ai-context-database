import { describe, expect, it } from "vitest";
import { MAX_GAP_MS, ViewClock } from "@/lib/visitTrack";

describe("the page clock", () => {
  it("counts time only while the page is in view", () => {
    const c = new ViewClock(0, true);
    c.tick(10_000);
    c.setVisible(false, 12_000); // 2 more seconds in view, then hidden
    c.tick(60_000); // a minute in a background tab: not counted
    c.setVisible(true, 70_000);
    c.tick(75_000);
    expect(c.snapshot().activeMs).toBe(17_000);
  });

  it("doesn't count a long gap, like a sleeping laptop", () => {
    const c = new ViewClock(0, true);
    c.tick(10 * 60_000);
    expect(c.snapshot().activeMs).toBe(MAX_GAP_MS);
  });

  it("adds up each demo step in the order reached, playing and paused, to the end", () => {
    const c = new ViewClock(0, true);
    c.setDemo({ step: null, title: "", total: 8, playing: false, done: false }, 0); // the cover
    c.setDemo({ step: 1, title: "Step 1 · Discover", total: 8, playing: true, done: false }, 5_000);
    c.setDemo({ step: 3, title: "Step 3 · Sources", total: 8, playing: true, done: false }, 25_000); // skipped ahead
    c.setDemo({ step: 3, title: "Step 3 · Sources", total: 8, playing: false, done: false }, 35_000); // paused
    c.setDemo({ step: 2, title: "Step 2 · Context database", total: 8, playing: true, done: false }, 55_000); // went back
    c.setDemo({ step: 8, title: "Step 8 · Review & launch", total: 8, playing: false, done: true }, 60_000);
    c.tick(62_000);
    const { activeMs, demo } = c.snapshot();
    expect(activeMs).toBe(62_000);
    expect(demo).toMatchObject({ total: 8, watchedMs: 57_000, playingMs: 35_000, furthest: 8, current: 8, done: true });
    expect(demo!.steps).toEqual([
      { n: 1, title: "Step 1 · Discover", ms: 20_000 },
      { n: 3, title: "Step 3 · Sources", ms: 30_000 },
      { n: 2, title: "Step 2 · Context database", ms: 5_000 },
      { n: 8, title: "Step 8 · Review & launch", ms: 2_000 },
    ]);
  });

  it("stops counting a demo when it goes away, and keeps what it added up", () => {
    const c = new ViewClock(0, true);
    c.setDemo({ step: 1, title: "Step 1", total: 8, playing: true, done: false }, 0);
    c.setDemo(null, 4_000);
    c.tick(20_000);
    const s = c.snapshot();
    expect(s.activeMs).toBe(20_000);
    expect(s.demo).toMatchObject({ watchedMs: 4_000, current: null, steps: [{ n: 1, ms: 4_000 }] });
  });

  it("has no demo for an ordinary page", () => {
    const c = new ViewClock(0, false);
    c.tick(5_000);
    expect(c.snapshot()).toEqual({ activeMs: 0, demo: null });
  });
});
