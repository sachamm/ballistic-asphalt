# Local development

Use Node.js 22 or later for repository checks. The scaffold has no npm dependencies
and runs directly in Foundry without a build step.

```powershell
node scripts/check.mjs
```

The check validates JSON, manifest asset paths, local module imports, and JavaScript
syntax. It does not emulate Foundry or claim that sheets have been live-tested.
Add focused Node behavioral tests when rules functions are implemented.

## Workspace

Integration checkout: `C:\Users\sacha\Projects\repos\ballistic-asphalt`

Initial task worktree:
`C:\Users\sacha\Projects\worktrees\ballistic-asphalt\project-setup`

Reserved initial runtime:
`C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\project-setup`

Future tasks:

```powershell
& C:\Users\sacha\Projects\tools\New-ProjectTask.cmd -Project ballistic-asphalt -Task <unique-name>
```

Each task uses its own branch, worktree, User Data directory, and available localhost
port. Check listeners before choosing a port. Do not share a running instance,
repoint another task's system link, or use real campaign data.

## Foundry smoke test (outstanding)

1. Use an isolated Foundry v14 User Data directory under the reserved runtime.
2. Place or link this worktree as its `Data/systems/ballistic-asphalt` directory.
   Inspect any existing target before creating a link. Never replace a link used
   by another task.
3. Select an unused localhost port after inspecting listeners, then start Foundry.
4. Create a disposable world using Ballistic Asphalt. Inspect startup and browser
   logs for module, model, localization, or template errors.
5. Create vehicle and driver Actors plus weapon and component Items. Edit their
   records, close/reopen their sheets, and reload the page to check persistence.
6. Drag Items onto a vehicle. Open them from its equipment list and edit ammunition
   or durability. Confirm the changes persist on the embedded Items.
7. Connect a player. Verify an owner can edit while an observer cannot, and both
   clients see persisted changes.
8. Record the exact build and outcome here before adding manifest verification.

No test instance, port, system link, world, or live runtime was configured during
the initial on-disk setup.
