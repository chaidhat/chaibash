import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runInteractive } from "../../../exec.js";
import { diffFolders } from "../../../git.js";
import { findOne, listWorkflows, listWorkflowVersions, withMinicor, type WorkflowVersion } from "../../../minicor.js";

/** `chai minicor workflow diff <workflow> <from> [to]`: opens what changed between two versions, or since `<from>`, in leaf. */
export async function diffMinicorWorkflow(query: string, from: string, to: string | undefined): Promise<void> {
  const { workflow, versions } = await withMinicor(async (callMinicor) => {
    const workflow = findOne(await listWorkflows(callMinicor), query, "workflow", ({ name }) => name);
    return { workflow, versions: await listWorkflowVersions(callMinicor, workflow) };
  });
  const newest = versions.at(-1);
  if (!newest) throw new Error(`\`${workflow.name}\` has no versions`);
  const before = findVersion(versions, from, workflow.id);
  const after = to === undefined ? newest : findVersion(versions, to, workflow.id);
  await showDiff(before, after);
}

function findVersion(versions: WorkflowVersion[], number: string, workflowId: string): WorkflowVersion {
  const version = versions.find((candidate) => String(candidate.number) === number);
  if (!version) throw new Error(`no version \`${number}\`. Run \`chai minicor workflow ls ${workflowId}\` to see them all`);
  return version;
}

/** Opens the diff in leaf, or prints it when the output is captured or piped, since leaf needs a terminal. */
async function showDiff(before: WorkflowVersion, after: WorkflowVersion): Promise<void> {
  const folder = await mkdtemp(path.join(tmpdir(), "chai-minicor-"));
  try {
    await writeFiles(path.join(folder, "a"), before.files);
    await writeFiles(path.join(folder, "b"), after.files);
    const patch = await diffFolders("a", "b", folder);
    if (patch === "") {
      console.error(`Versions ${before.number} and ${after.number} are the same`);
    } else if (process.stdout.isTTY) {
      const patchFile = path.join(folder, `${before.number}-${after.number}.diff`);
      await writeFile(patchFile, patch);
      await runInteractive("leaf", ["diff", "--patch", patchFile]);
    } else {
      process.stdout.write(patch);
    }
  } finally {
    await rm(folder, { recursive: true });
  }
}

async function writeFiles(folder: string, files: Map<string, string>): Promise<void> {
  await mkdir(folder);
  for (const [name, contents] of files) await writeFile(path.join(folder, name), contents);
}
