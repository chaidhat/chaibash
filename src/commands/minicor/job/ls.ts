import { styleText } from "node:util";
import {
  type CallMinicor,
  currentVersionNumber,
  findOne,
  type Job,
  type JobStep,
  listJobs,
  listJobSteps,
  listWorkflows,
  localTime,
  type Workflow,
  withMinicor,
} from "../../../minicor.js";

/** `chai minicor job ls [job]`: lists the jobs, or the workflows one job runs with the version each is at. */
export async function listMinicorJobs(query: string | undefined): Promise<void> {
  await withMinicor(async (callMinicor) => {
    const jobs = await listJobs(callMinicor);
    if (query === undefined) {
      for (const job of jobs) console.log(jobLine(job));
      return;
    }

    const job = findOne(jobs, query, "job", ({ path }) => path);
    const [steps, workflows] = await Promise.all([listJobSteps(callMinicor, job), listWorkflows(callMinicor)]);
    const lines = await Promise.all(stepsByWorkflow(steps).map((step) => workflowLine(callMinicor, step, workflows)));
    console.log(jobLine(job));
    for (const line of lines) console.log(line);
  });
}

function jobLine(job: Job): string {
  const published = job.publishedAt === null ? "" : `  ${localTime(job.publishedAt)}`;
  const draft = job.draft ? styleText("yellow", "  unpublished draft") : "";
  return `${job.method} ${job.path}${styleText("gray", `${published}  ${job.id}`)}${draft}`;
}

/** Keeps the first step that runs each workflow, since a job often runs the same one in many steps. */
function stepsByWorkflow(steps: JobStep[]): JobStep[] {
  const firstSteps = new Map<string, JobStep>();
  for (const step of steps) {
    const workflow = step.workflow?.workflowVersionId ?? workflowIdOf(step);
    if (workflow !== undefined && !firstSteps.has(workflow)) firstSteps.set(workflow, step);
  }
  return [...firstSteps.values()];
}

function workflowIdOf(step: JobStep): string | undefined {
  const id = step.workflowId ?? step.workflow?.workflowId;
  return id === undefined || id === null ? undefined : String(id);
}

async function workflowLine(callMinicor: CallMinicor, step: JobStep, workflows: Workflow[]): Promise<string> {
  const pinnedVersion = step.workflow?.workflowVersionId;
  if (pinnedVersion !== undefined) return `${step.name}  pinned to version ${pinnedVersion}`;

  const id = workflowIdOf(step);
  const workflow = workflows.find((candidate) => candidate.id === id);
  if (!workflow) return `${step.name}  ${styleText("yellow", `workflow ${id} is archived or gone`)}`;
  const version = await currentVersionNumber(callMinicor, workflow);
  return `${workflow.name}  ${styleText("gray", workflow.id)}  version ${version ?? "none"}`;
}
