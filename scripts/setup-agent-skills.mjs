// aiux-setup-agent-skills: 1
// The number above is this script's revision. aiux doctor replaces a project's
// copy only when its revision is lower than the template's (a copy with no
// revision line predates it), so bump it whenever the script's behaviour
// changes.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

// Retired packs, mapped to the pack that ships their skills now. Apps
// scaffolded before the move still declare them, and copying one would merge
// its frozen files into the replacement's skill directory. aiux doctor removes
// them from package.json (package.agent-pack.retired).
const retiredPacks = {
  '@servicenow/agent-pack-accessibility': '@servicenow/agent-pack-aiux'
};

const agentPackName = /^@servicenow\/agent-pack-[a-z0-9][a-z0-9._-]*$/;

// Every ServiceNow agent pack the app declares, in dependencies or
// devDependencies, except retired ones. Reading package.json (not scanning
// node_modules) means a pack added to package.json is copied with no edit to
// this script, and a stale pack left in node_modules after its removal is not.
// A missing or unreadable package.json copies nothing; the install still
// succeeds.
function declaredAgentPacks() {
  let pkg;
  try {
    pkg = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')
    );
  } catch {
    return [];
  }
  const names = new Set();
  const retired = new Set();
  for (const field of ['dependencies', 'devDependencies']) {
    const deps = pkg?.[field];
    if (!deps || typeof deps !== 'object') continue;
    for (const name of Object.keys(deps)) {
      if (!agentPackName.test(name)) continue;
      (Object.hasOwn(retiredPacks, name) ? retired : names).add(name);
    }
  }
  for (const name of retired) {
    console.log(
      `Skipped retired agent pack '${name}' (its skills ship in ` +
        `'${retiredPacks[name]}'); remove it from package.json.`
    );
  }
  // Sorted so the copy order is stable across installs. copySkills overwrites,
  // so when two packs ship the same skill name the later pack always wins.
  return [...names].sort();
}

const skillSources = declaredAgentPacks();
const targetDir = path.join(rootDir, '.claude', 'skills');

// Deprecated in favor of aiux-build — never copy these into a scaffolded app.
const deprecatedSkills = new Set(['aiux-app', 'aiux-element', 'aiux-widget']);

// Skills this repo owns, replaced rather than merged so files they stop
// shipping (such as ui-discovery's former scripts and widget references) don't
// linger. .claude/skills is committed, so git shows and restores local edits.
const replacedSkills = new Set(['ui-discovery']);
const replaced = new Set();

// Copy one pack's skills into .claude/skills and return how many were copied.
// A missing pack is skipped rather than fatal: this script runs as a
// `postinstall` hook, so it must never fail `pnpm install` — e.g. a
// production/CI install (`--prod`, `--ignore-scripts` aside) that prunes the
// dev-dependency packs should still succeed.
function copySkills(packageName) {
  const skillsDir = path.join(rootDir, 'node_modules', packageName, 'skills');
  if (!fs.existsSync(skillsDir)) return 0;

  fs.mkdirSync(targetDir, {recursive: true});
  let count = 0;
  for (const entry of fs.readdirSync(skillsDir, {withFileTypes: true})) {
    if (!entry.isDirectory()) continue;
    if (deprecatedSkills.has(entry.name)) continue;
    const installedDir = path.join(targetDir, entry.name);
    if (replacedSkills.has(entry.name)) {
      fs.rmSync(installedDir, {recursive: true, force: true});
      replaced.add(entry.name);
    }
    fs.cpSync(path.join(skillsDir, entry.name), installedDir, {
      recursive: true,
      force: true
    });
    count++;
  }
  return count;
}

let total = 0;
for (const packageName of skillSources) total += copySkills(packageName);

// Retired skills, mapped to the skill that replaces them. copySkills only
// touches directories the current pack still ships, so a retired skill's
// directory is never removed on its own — it would sit in .claude/skills
// forever. Left there, it competes with its replacement: an agent scanning
// available skills can invoke the retired one instead, and its content is
// now frozen (no longer generated), so it silently goes stale. Only remove
// it once the replacement is actually present, so a pruned/offline install
// that shipped neither never leaves a project with no skill at all.
const retiredSkills = {'component-discovery': 'ui-discovery'};
for (const [oldName, newName] of Object.entries(retiredSkills)) {
  const oldDir = path.join(targetDir, oldName);
  if (fs.existsSync(oldDir) && fs.existsSync(path.join(targetDir, newName))) {
    fs.rmSync(oldDir, {recursive: true, force: true});
    console.log(
      `Removed retired skill '${oldName}' (superseded by '${newName}')`
    );
  }
}

// The widget catalog and source cache read by ui-discovery's former scripts.
// The current skill reads widgets live, so the cache is only stale data.
const uiDiscoveryCache = path.join(rootDir, '.agents', 'cache', 'ui-discovery');
if (replaced.has('ui-discovery') && fs.existsSync(uiDiscoveryCache)) {
  fs.rmSync(uiDiscoveryCache, {recursive: true, force: true});
  console.log('Removed the retired UI discovery cache');
}

// Create .agents/skills -> .claude/skills link so other agents discover the
// same skills without a separate copy. Only when .claude/skills actually
// exists — e.g. a --prod install that pruned the agent-pack devDeps never
// populated it, and a link to a nonexistent directory would just dangle.
//
// POSIX: a relative symlink (portable across machines/checkouts).
// Windows: symlinks need Administrator privileges or Developer Mode enabled,
// which most users don't have — use a directory junction instead, which
// needs neither (but requires an absolute target).
const agentsSkillsLink = path.join(rootDir, '.agents', 'skills');
const isWindows = process.platform === 'win32';
const agentsLinkTarget = isWindows
  ? targetDir
  : path.join('..', '.claude', 'skills');
const linkType = isWindows ? 'junction' : undefined;
const linkKind = isWindows ? 'junction' : 'symlink';
if (fs.existsSync(targetDir)) {
  try {
    const existing = fs.lstatSync(agentsSkillsLink);
    if (
      existing.isSymbolicLink() &&
      fs.readlinkSync(agentsSkillsLink) === agentsLinkTarget
    ) {
      // Already correct — nothing to do.
    } else {
      fs.rmSync(agentsSkillsLink, {recursive: true, force: true});
      fs.mkdirSync(path.dirname(agentsSkillsLink), {recursive: true});
      fs.symlinkSync(agentsLinkTarget, agentsSkillsLink, linkType);
      console.log(`Updated .agents/skills ${linkKind} → .claude/skills`);
    }
  } catch {
    fs.mkdirSync(path.dirname(agentsSkillsLink), {recursive: true});
    fs.symlinkSync(agentsLinkTarget, agentsSkillsLink, linkType);
    console.log(`Created .agents/skills ${linkKind} → .claude/skills`);
  }
}

if (total > 0) {
  console.log(
    `Copied ${total} ServiceNow agent skill(s) to ${path.relative(rootDir, targetDir)}`
  );
} else {
  console.log(
    'ServiceNow agent packs not found in node_modules — skipping skill copy. ' +
      'They are copied automatically on `pnpm install`; run `pnpm agent:skills` to retry.'
  );
}
