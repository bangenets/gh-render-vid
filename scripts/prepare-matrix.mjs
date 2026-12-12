// Builds the render matrix from either a manual workflow input or
// render-queue.json. Only project paths inside projects/ are accepted.
import { readFileSync, existsSync, appendFileSync } from "node:fs";

const manual = (process.env.MANUAL_PROJECT || "").trim();
let projects;
if (manual) {
  projects = [manual];
} else {
  const queue = JSON.parse(readFileSync("render-queue.json", "utf8"));
  projects = queue.projects;
}

if (!Array.isArray(projects) || projects.length === 0) {
  console.error("No projects to render.");
  process.exit(1);
}

const pattern = /^projects\/[a-z0-9][a-z0-9._-]*$/;
for (const project of projects) {
  if (!pattern.test(project)) {
    console.error(`Rejected project path: ${project}`);
    process.exit(1);
  }
  if (!existsSync(`${project}/package.json`)) {
    console.error(`Missing package.json in ${project}`);
    process.exit(1);
  }
}

const matrix = JSON.stringify({ include: projects.map((project) => ({ project })) });
console.log(`Rendering: ${projects.join(", ")}`);
appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${matrix}\n`);
