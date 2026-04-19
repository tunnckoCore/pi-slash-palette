# pi-slash-palette

A Pi Coding Agent extension that adds a `Ctrl+Shift+P` command palette.

It is meant to feel like Pi's slash-command launcher, but usable while you're mid-draft.

## What it does

- Opens a searchable overlay with `Ctrl+Shift+P`
- Also exposes `/palette`
- Lists extension, prompt, and skill slash commands via `pi.getCommands()`
- Adds built-in session-name actions:
  - set session name
  - clear session name
  - show current session name
- Tries to preserve your current editor draft when it dispatches a slash command

## Install

### From git

```bash
pi install git:github.com/tunnckoCore/pi-slash-palette
```

Then run:

```bash
/reload
```

### Local development

Put this folder under one of Pi's extension locations, for example:

- `~/.pi/agent/extensions/pi-slash-palette`
- `.pi/extensions/pi-slash-palette`

Pi loads the TypeScript directly.

## Usage

- Press `Ctrl+Shift+P`
- Type to filter
- `↑` / `↓` to move
- `Enter` to choose
- `Esc` to close

### Commands

For slash commands, the palette asks for optional arguments, then dispatches:

```text
/<command> [args]
```

### Session naming

The palette includes built-in actions for session naming so you can rename a session without having to start a prompt with `/`.

## Notes / current limits

- Pi documents `pi.getCommands()` for extension, prompt, and skill commands.
- Pi's built-in interactive commands like `/model`, `/resume`, and `/tree` are not exposed there, so this extension does not include them yet.
- Extension shortcuts are checked before Pi's built-in app shortcuts, so this can use `Ctrl+Shift+P` even though Pi normally uses that chord for backward model cycling.

## Repo

- GitHub: https://github.com/tunnckoCore/pi-slash-palette
