import "server-only";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

let client: ElevenLabsClient | undefined;

/** Turns an alert into an MP3 spoken by the configured ElevenLabs voice. */
export async function speak(text: string): Promise<Uint8Array> {
  client ??= new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  const stream = await client.textToSpeech.convert(
    process.env.ELEVENLABS_VOICE_ID || "CwhRBWXzGAHq8TQ4Fs17",
    {
      text,
      modelId: process.env.ELEVENLABS_MODEL_ID || "eleven_v4",
      outputFormat: "mp3_44100_128",
    },
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
