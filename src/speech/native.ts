import type {
  SpeechRecognitionPlugin,
  UtteranceOptions,
} from "@capacitor-community/speech-recognition";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";

/**
 * The iOS speech plugin.
 *
 * The npm package ships CocoaPods-only, so the native class is vendored into
 * the Xcode project (ios/App/App/SpeechRecognitionPlugin.swift) and extended
 * with a synthesis bridge. The extra methods are declared here.
 */

export interface NativeVoice {
  identifier: string;
  name: string;
  language: string;
  /** AVSpeechSynthesisVoiceQuality: 1 default, 2 enhanced, 3 premium. */
  quality: number;
}

export interface NativeUtteranceOptions extends UtteranceOptions {
  /** Enable iOS voice-processing echo cancellation so the mic can stay open during playback. */
  voiceProcessing?: boolean;
}

export interface NativeSpeechPlugin extends SpeechRecognitionPlugin {
  start(options?: NativeUtteranceOptions): Promise<{ matches?: string[] }>;
  listSynthesisVoices(): Promise<{ voices: NativeVoice[] }>;
  speakNative(options: { text: string; voiceId: string }): Promise<void>;
  stopNative(): Promise<void>;
  setIdleTimerDisabled(options: { disabled: boolean }): Promise<void>;
}

export const NativeSpeech = SpeechRecognition as NativeSpeechPlugin;

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

export const isNativePlatform = (): boolean =>
  typeof window !== "undefined" && !!window.Capacitor?.isNativePlatform?.();
