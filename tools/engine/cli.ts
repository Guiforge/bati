// Engine CLI entry, the logic lives in run.ts so jest can reach it in-process.
import { run } from "./run";

const { code, stdout, stderr } = run(process.argv.slice(2));
if (stdout) process.stdout.write(stdout);
if (stderr) process.stderr.write(stderr);
process.exitCode = code;
