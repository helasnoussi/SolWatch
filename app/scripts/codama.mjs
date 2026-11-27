// Regenerates the typed Solana client in src/generated/solwatch from the
// Anchor IDL. Run after every `anchor build`: npm run codama
import { readFileSync } from "node:fs";
import { createFromRoot } from "codama";
import { rootNodeFromAnchor } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";

const idl = JSON.parse(
  readFileSync(new URL("../../program/idl/solwatch.json", import.meta.url), "utf8"),
);
const codama = createFromRoot(rootNodeFromAnchor(idl));
await codama.accept(
  renderVisitor(new URL("../src/generated/solwatch", import.meta.url).pathname, {
    deleteFolderBeforeRendering: true,
  }),
);
console.log("Generated src/generated/solwatch");
