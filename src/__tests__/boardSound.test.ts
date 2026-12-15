import { describe, expect, it } from "vitest";
import { needsWarmStream, schedulingLead, soundKindForMove, startWarmStream } from "../lib/boardSound";

describe("soundKindForMove", () => {
  it("distingue petit et grand roque", () => {
    expect(soundKindForMove("O-O")).toBe("castle");
    expect(soundKindForMove("O-O-O")).toBe("castleLong");
  });

  it("donne la priorité à l'échec et au mat sur le roque", () => {
    expect(soundKindForMove("O-O+")).toBe("check");
    expect(soundKindForMove("O-O-O#")).toBe("mate");
  });

  it("garde déplacement et prise", () => {
    expect(soundKindForMove("Nf3")).toBe("move");
    expect(soundKindForMove("exd5")).toBe("capture");
    expect(soundKindForMove("e5", true)).toBe("capture");
  });
});

describe("keeping the audio output awake (Firefox)", () => {
  it("only Firefox needs it", () => {
    expect(needsWarmStream("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0")).toBe(true);
    expect(needsWarmStream("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36")).toBe(false);
  });

  it("plays a looping, inaudible signal until it is stopped", () => {
    const calls: string[] = [];
    const source = { buffer: null as unknown, loop: false, connect: () => calls.push("source.connect"), start: () => calls.push("source.start"), stop: () => calls.push("source.stop"), disconnect: () => calls.push("source.disconnect") };
    const gain = { gain: { value: 1 }, connect: () => calls.push("gain.connect"), disconnect: () => calls.push("gain.disconnect") };
    const context = {
      sampleRate: 100,
      destination: {},
      createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
      createBufferSource: () => source,
      createGain: () => gain,
    } as unknown as AudioContext;
    const stop = startWarmStream(context);
    expect(source.loop).toBe(true);
    expect(gain.gain.value).toBeGreaterThan(0);
    expect(gain.gain.value).toBeLessThanOrEqual(0.0002);
    expect(calls).toContain("source.start");
    stop();
    expect(calls).toEqual(expect.arrayContaining(["source.stop", "source.disconnect", "gain.disconnect"]));
  });
});

describe("scheduling lead", () => {
  it("schedules Firefox sounds ahead of its lagging clock, and others right away", () => {
    expect(schedulingLead("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0")).toBeGreaterThanOrEqual(0.04);
    expect(schedulingLead("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36")).toBe(0);
  });
});
