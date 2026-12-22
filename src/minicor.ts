import { createCallResult, createRuntime, type Runtime } from "mcporter";

/** MB2's workspace, the only one Arini has in Minicor. */
const WORKSPACE_ID = 264;

const SERVER = "minicor";

/** The only tools `chai` may call. All of them just read, since this server can also publish and delete live jobs. */
const ALLOWED_TOOLS = [
  "get_flow_versions",
  "get_job",
  "list_jobs",
  "list_routers",
  "list_workflow_flows",
  "list_workflow_versions",
  "list_workflows",
] as const;

/** Calls one Minicor tool and returns its parsed JSON answer. */
export type CallMinicor = <Answer>(tool: (typeof ALLOWED_TOOLS)[number], args: Record<string, unknown>) => Promise<Answer>;

export interface Workflow {
  id: string;
  name: string;
  /** `native` workflows are versioned as a whole. `api` workflows, Minicor's older kind, are versioned step by step. */
  engine: "native" | "api";
  /** Only on native workflows. */
  currentVersionNumber?: number;
}

/** A workflow as it stood right after one publish. */
export interface WorkflowVersion {
  /** `3` for a native workflow, or the step version's own id, like `58710`, for an api one. */
  number: number;
  createdAt: string;
  /** The step this version changed for an api workflow, or who published it for a native one. */
  detail: string;
  /** The whole workflow at this version, as file contents by file name. */
  files: Map<string, string>;
}

export interface Job {
  id: string;
  routerId: string;
  method: string;
  path: string;
  publishedAt: string | null;
  /** True when the job has a draft that is not published yet. */
  draft: boolean;
}

export interface JobStep {
  name: string;
  /** Set when the step runs an api workflow. */
  workflowId?: number | null;
  /** Set when the step runs a native workflow: its current version, or one pinned version. */
  workflow?: { workflowId?: number | string; workflowVersionId?: string };
  /** The steps inside a group step. */
  steps?: JobStep[];
}

interface ApiStep {
  id: number;
  name: string;
  executionOrder: number;
  language: string;
  currentFlowVersion: { id: number };
}

interface NativeVersion {
  version: number;
  createdAt: string;
  createdBy: string;
  definition: { steps: { id: string; language?: string; program?: string }[] };
}

/** Connects to Minicor, runs `use`, then disconnects. Opens the browser to sign in when mcporter has no login saved. */
export async function withMinicor<Result>(use: (callMinicor: CallMinicor) => Promise<Result>): Promise<Result> {
  const runtime = await createRuntime({
    servers: [
      {
        name: SERVER,
        command: { kind: "http", url: new URL("https://mcp.minicor.com/mcp") },
        auth: "oauth",
        allowedTools: ALLOWED_TOOLS,
      },
    ],
    clientInfo: { name: "chaibash", version: "0.1.0" },
    // mcporter's own logger prints to stdout, which is only for results here.
    logger: { info: console.error, warn: console.error, error: console.error },
  });
  try {
    return await use((tool, args) => callTool(runtime, tool, args));
  } finally {
    await runtime.close();
  }
}

async function callTool<Answer>(runtime: Runtime, tool: string, args: Record<string, unknown>): Promise<Answer> {
  const answer = (await runtime.callTool(SERVER, tool, { args })) as { isError?: boolean };
  const text = createCallResult(answer).text() ?? "";
  if (answer.isError) throw new Error(`Minicor's \`${tool}\` failed: ${text}`);
  return JSON.parse(text) as Answer;
}

/** Lists the workspace's workflows by name, archived ones left out. */
export async function listWorkflows(callMinicor: CallMinicor): Promise<Workflow[]> {
  const workflows = await callMinicor<Workflow[]>("list_workflows", { workspaceId: WORKSPACE_ID });
  return workflows.sort((first, second) => first.name.localeCompare(second.name));
}

/** Lists every version of a workflow, oldest first. */
export async function listWorkflowVersions(callMinicor: CallMinicor, workflow: Workflow): Promise<WorkflowVersion[]> {
  return workflow.engine === "native" ? nativeVersions(callMinicor, workflow) : apiVersions(callMinicor, workflow);
}

async function nativeVersions(callMinicor: CallMinicor, workflow: Workflow): Promise<WorkflowVersion[]> {
  const versions: WorkflowVersion[] = [];
  let totalPages = 1;
  for (let page = 0; page < totalPages; page++) {
    const answer = await callMinicor<{ content: NativeVersion[]; totalPages: number }>("list_workflow_versions", {
      workspaceId: WORKSPACE_ID,
      workflowId: workflow.id,
      page,
    });
    totalPages = answer.totalPages;
    for (const version of answer.content) {
      versions.push({
        number: version.version,
        createdAt: version.createdAt,
        detail: version.createdBy,
        files: nativeFiles(version.definition),
      });
    }
  }
  return versions.sort((first, second) => first.number - second.number);
}

/** Splits a native workflow into one code file per step, plus `workflow.json` for everything else about it. */
function nativeFiles(definition: NativeVersion["definition"]): Map<string, string> {
  const files = new Map<string, string>();
  const stepSettings: object[] = [];
  for (const step of definition.steps) {
    const { program, ...settings } = step;
    stepSettings.push(settings);
    if (program !== undefined) files.set(`${fileSafe(step.id)}.${step.language ?? "txt"}`, program);
  }
  files.set("workflow.json", JSON.stringify({ ...definition, steps: stepSettings }, null, 2));
  return files;
}

/** Builds an api workflow's versions from its steps' versions. Their ids only count up, so version 58710 is every step at its newest id up to 58710. */
async function apiVersions(callMinicor: CallMinicor, workflow: Workflow): Promise<WorkflowVersion[]> {
  const stepVersions = await Promise.all(
    (await listApiSteps(callMinicor, workflow.id)).map(async (step) => {
      const versions = await callMinicor<{ id: number; program: string; createdAt: string }[]>("get_flow_versions", { flowId: step.id });
      return versions.map((version) => ({ ...version, step }));
    }),
  );

  const files = new Map<string, string>();
  const versions: WorkflowVersion[] = [];
  for (const { id, program, createdAt, step } of stepVersions.flat().sort((first, second) => first.id - second.id)) {
    files.set(`${step.executionOrder}-${fileSafe(step.name)}.${step.language}`, program);
    versions.push({ number: id, createdAt, detail: `${step.executionOrder}. ${step.name}`, files: new Map(files) });
  }
  return versions;
}

async function listApiSteps(callMinicor: CallMinicor, workflowId: string): Promise<ApiStep[]> {
  return callMinicor<ApiStep[]>("list_workflow_flows", { workflowId });
}

/** Returns a workflow's current version number, or null for an api workflow with no steps. */
export async function currentVersionNumber(callMinicor: CallMinicor, workflow: Workflow): Promise<number | null> {
  if (workflow.engine === "native") return workflow.currentVersionNumber ?? null;
  const steps = await listApiSteps(callMinicor, workflow.id);
  if (steps.length === 0) return null;
  return Math.max(...steps.map((step) => step.currentFlowVersion.id));
}

/** Lists the jobs on every router in the workspace. */
export async function listJobs(callMinicor: CallMinicor): Promise<Job[]> {
  const { routers } = await callMinicor<{ routers: { id: string }[] }>("list_routers", { workspaceId: WORKSPACE_ID, limit: 100 });
  const jobs: Job[] = [];
  for (const router of routers) {
    let cursor: string | null = null;
    do {
      const answer: { jobs: Omit<Job, "routerId">[]; nextCursor: string | null } = await callMinicor("list_jobs", {
        workspaceId: WORKSPACE_ID,
        routerId: router.id,
        limit: 100,
        ...(cursor === null ? {} : { cursor }),
      });
      for (const job of answer.jobs) jobs.push({ ...job, routerId: router.id });
      cursor = answer.nextCursor;
    } while (cursor !== null);
  }
  return jobs;
}

/** Lists a job's published steps, with the steps inside a group step right after it. */
export async function listJobSteps(callMinicor: CallMinicor, job: Job): Promise<JobStep[]> {
  const answer = await callMinicor<{ job: { definition: { steps: JobStep[] } | null } }>("get_job", {
    workspaceId: WORKSPACE_ID,
    routerId: job.routerId,
    routeId: job.id,
  });
  return withNestedSteps(answer.job.definition?.steps ?? []);
}

function withNestedSteps(steps: JobStep[]): JobStep[] {
  return steps.flatMap((step) => [step, ...withNestedSteps(step.steps ?? [])]);
}

/** Finds the one item whose id or label is `query`, or else the only one with `query` in its label. `kind` names the items in errors. */
export function findOne<Item extends { id: string }>(items: Item[], query: string, kind: string, label: (item: Item) => string): Item {
  const wanted = query.toLowerCase();
  const exact = items.filter((item) => item.id === query || label(item).toLowerCase() === wanted);
  const matches = exact.length > 0 ? exact : items.filter((item) => label(item).toLowerCase().includes(wanted));
  const [match, ...others] = matches;
  if (!match) throw new Error(`no ${kind} matches \`${query}\`. Run \`chai minicor ${kind} ls\` to see them all`);
  if (others.length === 0) return match;

  const shown = matches.slice(0, 10).map((item) => `  ${label(item)}  ${item.id}`);
  if (matches.length > shown.length) shown.push(`  ...and ${matches.length - shown.length} more`);
  throw new Error(`\`${query}\` matches ${matches.length} ${kind}s. Give the id or more of the name:\n${shown.join("\n")}`);
}

/** Formats a Minicor timestamp in this computer's time zone, like `2026-12-21 16:19`, which is how Swedish writes dates. */
export function localTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
}

/** Turns a step's id or name into a plain file name, so nothing in it can point outside the folder it is written to. */
function fileSafe(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
