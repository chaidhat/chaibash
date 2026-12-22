import { styleText } from "node:util";
import { findOne, listWorkflows, listWorkflowVersions, localTime, withMinicor } from "../../../minicor.js";

/** `chai minicor workflow ls [workflow]`: lists the workflows, or one workflow's versions with the newest first. */
export async function listMinicorWorkflows(query: string | undefined): Promise<void> {
  await withMinicor(async (callMinicor) => {
    const workflows = await listWorkflows(callMinicor);
    if (query === undefined) {
      for (const workflow of workflows) console.log(`${workflow.name}  ${styleText("gray", workflow.id)}`);
      return;
    }

    const workflow = findOne(workflows, query, "workflow", ({ name }) => name);
    const versions = await listWorkflowVersions(callMinicor, workflow);
    console.log(`${workflow.name}  ${styleText("gray", workflow.id)}`);
    for (const version of versions.reverse()) {
      console.log(`${version.number}  ${styleText("gray", localTime(version.createdAt))}  ${version.detail}`);
    }
  });
}
