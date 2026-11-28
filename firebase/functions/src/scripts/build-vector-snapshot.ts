import "../firebase-admin.js";
import { buildFullVectorSnapshot } from "../safety-gate-vector-snapshot.js";

async function main(): Promise<void> {
  const startedAt = Date.now();
  const manifest = await buildFullVectorSnapshot();
  console.log(
    JSON.stringify(
      {
        ...manifest,
        durationMs: Date.now() - startedAt,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  console.error("Failed to build vector snapshot", error);
  process.exitCode = 1;
});
