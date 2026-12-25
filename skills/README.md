# Knutpunkt Agent Skills

Agent skill for working with Knutpunkt boards from Claude Code and GitHub Copilot. It
suits agents that run in many projects against many boards at once.

```
skills/
├── install.sh
└── knutpunkt/
    ├── SKILL.md                    # the skill itself
    ├── scripts/kp                  # CLI over the Knutpunkt REST API (Node 20+, no deps)
    └── references/
        ├── task-writing.md         # loaded only when writing a task description
        └── api.md                  # endpoints kp does not wrap
```

## Install

### Claude Code

```sh
./skills/install.sh
```

This symlinks `skills/knutpunkt` into `~/.claude/skills/`, so the skill is available in
every project and this repository stays the source of truth. Use `--copy` for a
standalone copy, `--uninstall` to remove.

### GitHub Copilot

`install.sh` only covers Claude Code. For Copilot, link the same folder from the root of
this repository:

```sh
mkdir -p ~/.copilot/skills
ln -s "$PWD/skills/knutpunkt" ~/.copilot/skills/knutpunkt
```

### Put `kp` on PATH

```sh
ln -s ~/.claude/skills/knutpunkt/scripts/kp ~/.local/bin/kp
```

Not strictly required — the skill can invoke the CLI by its full path — but it makes the
permission rule below much tidier, and lets you use `kp` from your own shell.

### Avoid a permission prompt per call

In Claude Code, every `kp` invocation is a `Bash` call and will raise a permission
prompt unless it is allowlisted. Add to
`~/.claude/settings.json`:

```json
{
  "permissions": {
    "allow": ["Bash(kp:*)"]
  }
}
```

Merge this into any `permissions.allow` array you already have rather than replacing it.

The rule matches on the command as written, so it only covers invocations of `kp`
itself — it requires the PATH symlink above. Without it, allowlist the full path
instead:

```json
{
  "permissions": {
    "allow": ["Bash(~/.claude/skills/knutpunkt/scripts/kp:*)"]
  }
}
```

Use `.claude/settings.json` inside a project instead of `~/.claude/settings.json` if you
want the allowance scoped to that project rather than to every session. Note that this
allows all `kp` subcommands, including `kp rm <n> --yes`; narrow it to specific
subcommands (`"Bash(kp ls:*)"`, `"Bash(kp get:*)"`) if you want deletions to keep
prompting.

## How it works

**Context.** The skill costs one description line (~30 tokens) until the model actually
needs it; the task-writing guidance loads only when a task is being written.

**Multiple boards.** `kp` finds the instance whose `--project-path` contains the current
directory, so agents in different projects (or git worktrees) each talk to their own
board with no per-project configuration.

**Task references.** `kp` accepts board numbers (`kp get 12`) and resolves them to the
UUIDs the API requires.

## Running boards for several projects

```sh
./start.sh ~/projects/foo/tasks --port=8090 --project-path=~/projects/foo --title="Foo"
./start.sh ~/projects/bar/tasks --port=8091 --project-path=~/projects/bar --title="Bar"
```

`--project-path` is what makes resolution automatic. Check it with `kp instances` and
`kp where`.

Each instance registers itself in `~/.knutpunkt/instances.json` (override the directory
with `$KNUTPUNKT_HOME`), so `kp` finds boards on any port rather than only the default
8080–8099 scan range. Resolution still works without the registry — a board on an
unusual port whose registration failed remains discoverable within the scan range, and
`--ports 9000-9010` always overrides both. Boards from a backend build that predates the
registry simply don't appear in the file and are found by scanning as before.
