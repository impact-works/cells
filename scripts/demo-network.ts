import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const file = fileURLToPath(new URL("../demo/compose.yaml", import.meta.url));

async function compose(project: string, port: number, ...args: string[]) {
  try {
    const { stdout } = await run("docker", ["compose", "-p", project, "-f", file, ...args], {
      env: { ...process.env, CELLS_GROUP_PORT: String(port) },
      timeout: args[0] === "up" ? 600_000 : 60_000,
    });
    return stdout.trim();
  } catch (error) {
    // execFile errors can contain stdout, including the entire private grant.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error("Install Docker with Compose v2.");
    const stderr = (error as { stderr?: string }).stderr ?? "";
    if (args[0] === "exec") {
      const operation = stderr.match(/Error: Group Host fixture: ([\w. ]+) failed \(\d{3}[\w ]*\)/)?.[1];
      throw new Error(`NCLT setup failed at ${operation ?? "local authorisation"}. Check the identity and Group Host services.`);
    }
    throw new Error(`Docker Compose ${args[0]} failed for ${project} (port ${port}). ${stderr.trim().split("\n").at(-1)}`);
  }
}

export async function networkId(project: string, port: number) {
  const services = await compose(project, port, "ps", "--all", "--format", "{{.ID}} {{.State}}");
  return services.split("\n").sort().join("\n");
}

export async function startNetwork(project: string, port: number, config: string) {
  await compose(project, port, "up", "--build", "--wait", "--wait-timeout", "100");
  const result = await compose(project, port, "exec", "-T", "identity", "node", "provision.mjs", String(port));
  await writeFile(config, result, { flag: "wx", mode: 0o600 });
}

export async function stopNetwork(project: string, port: number) {
  await compose(project, port, "down", "--volumes", "--rmi", "local");
}
