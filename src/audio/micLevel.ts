/**
 * A loudness meter on the microphone, for the orb while it listens.
 *
 * Speech recognition owns its own capture; this opens a second, analysis-only
 * stream and releases it the moment listening stops, so the browser's
 * recording indicator never outlives the session.
 */

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let stream: MediaStream | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let starting: Promise<void> | null = null;
let buf: Uint8Array<ArrayBuffer> | null = null;

export const startMicMeter = (): Promise<void> => {
  if (stream) return Promise.resolve();
  if (starting) return starting;
  starting = (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      // A stop that raced the permission prompt wins.
      if (!starting) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source = ctx.createMediaStreamSource(s);
      source.connect(analyser); // analysis only — never to the speakers
      stream = s;
    } catch {
      /* no microphone or permission refused: the orb falls back to its own motion */
    } finally {
      starting = null;
    }
  })();
  return starting;
};

export const stopMicMeter = (): void => {
  starting = null;
  source?.disconnect();
  source = null;
  analyser = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
};

/** Current microphone loudness 0..1, or null when the meter is not running. */
export const micLevel = (): number | null => {
  if (!analyser) return null;
  buf ??= new Uint8Array(new ArrayBuffer(analyser.fftSize));
  if (buf.length !== analyser.fftSize) buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / buf.length) * 4);
};
