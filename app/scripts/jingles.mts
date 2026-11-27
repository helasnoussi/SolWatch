// Generates the three alert jingles (one per severity) with ElevenLabs Sound Effects.
// Run once: node --env-file=.env.local scripts/jingles.mts
import { writeFileSync } from "node:fs";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });

const jingles = [
  { severity: 1, text: "Soft single glass chime notification, calm, clean, minimal UI sound", seconds: 1.2 },
  { severity: 2, text: "Bright two-note rising synth notification ping, modern app alert, clean", seconds: 1.5 },
  { severity: 3, text: "Urgent three-pulse digital alarm alert, tense but short, clean synth, no voice", seconds: 2 },
];

for (const j of jingles) {
  const stream = await client.textToSoundEffects.convert({
    text: j.text,
    durationSeconds: j.seconds,
    promptInfluence: 0.6,
    outputFormat: "mp3_44100_128",
  });
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const path = new URL(`../public/sounds/severity-${j.severity}.mp3`, import.meta.url);
  writeFileSync(path, bytes);
  console.log(`severity ${j.severity}: ${bytes.length} bytes`);
}
