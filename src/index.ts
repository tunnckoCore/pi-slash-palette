import type {
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	SlashCommandInfo,
	Theme,
} from "@mariozechner/pi-coding-agent";
import { CURSOR_MARKER, Key, type Focusable, matchesKey, truncateToWidth, visibleWidth } from "@mariozechner/pi-tui";

const PALETTE_COMMAND = "palette";
const PALETTE_SHORTCUT = Key.ctrlShift("p");

type PaletteAction = "session-name:set" | "session-name:clear" | "session-name:show";

type PaletteItem = {
	id: string;
	kind: "action" | "command";
	title: string;
	subtitle: string;
	keywords: string;
	action?: PaletteAction;
	command?: SlashCommandInfo;
};

function normalize(value: string): string {
	return value.trim().toLowerCase();
}

function buildPaletteItems(pi: ExtensionAPI): PaletteItem[] {
	const items: PaletteItem[] = [
		{
			id: "action:session-name:set",
			kind: "action",
			title: "Set session name…",
			subtitle: "Rename the current session without touching your draft",
			keywords: normalize("set session name rename current session"),
			action: "session-name:set",
		},
		{
			id: "action:session-name:clear",
			kind: "action",
			title: "Clear session name",
			subtitle: "Remove the current session display name",
			keywords: normalize("clear remove reset session name"),
			action: "session-name:clear",
		},
		{
			id: "action:session-name:show",
			kind: "action",
			title: "Show current session name",
			subtitle: "Display the active session name",
			keywords: normalize("show current session name display active"),
			action: "session-name:show",
		},
	];

	for (const command of pi.getCommands()) {
		if (command.name === PALETTE_COMMAND) continue;
		const source = command.source[0]?.toUpperCase() + command.source.slice(1);
		const description = command.description?.trim() || command.sourceInfo.path;
		items.push({
			id: `command:${command.name}`,
			kind: "command",
			title: `/${command.name}`,
			subtitle: `${source} • ${description}`,
			keywords: normalize(
				`${command.name} ${command.source} ${command.description ?? ""} ${command.sourceInfo.path ?? ""}`,
			),
			command,
		});
	}

	return items;
}

function filterItems(items: PaletteItem[], query: string): PaletteItem[] {
	const normalizedQuery = normalize(query);
	if (!normalizedQuery) return items;
	return items.filter((item) => item.keywords.includes(normalizedQuery) || normalize(item.title).includes(normalizedQuery));
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function padRight(value: string, width: number): string {
	const padding = Math.max(0, width - visibleWidth(value));
	return value + " ".repeat(padding);
}

class CommandPaletteOverlay implements Focusable {
	focused = false;
	private query = "";
	private cursor = 0;
	private selected = 0;

	constructor(
		private readonly theme: Theme,
		private readonly items: PaletteItem[],
		private readonly done: (result: PaletteItem | undefined) => void,
	) {}

	private get filteredItems(): PaletteItem[] {
		return filterItems(this.items, this.query);
	}

	private moveSelection(delta: number): void {
		const items = this.filteredItems;
		if (items.length === 0) {
			this.selected = 0;
			return;
		}
		this.selected = clamp(this.selected + delta, 0, items.length - 1);
	}

	private insertText(text: string): void {
		this.query = this.query.slice(0, this.cursor) + text + this.query.slice(this.cursor);
		this.cursor += text.length;
	}

	handleInput(data: string): void {
		if (matchesKey(data, Key.escape)) {
			this.done(undefined);
			return;
		}

		if (matchesKey(data, Key.enter)) {
			const choice = this.filteredItems[this.selected];
			if (choice) this.done(choice);
			return;
		}

		if (matchesKey(data, Key.up) || matchesKey(data, Key.ctrl("p"))) {
			this.moveSelection(-1);
			return;
		}

		if (matchesKey(data, Key.down) || matchesKey(data, Key.ctrl("n"))) {
			this.moveSelection(1);
			return;
		}

		if (matchesKey(data, Key.home)) {
			this.cursor = 0;
			return;
		}

		if (matchesKey(data, Key.end)) {
			this.cursor = this.query.length;
			return;
		}

		if (matchesKey(data, Key.left)) {
			this.cursor = Math.max(0, this.cursor - 1);
			return;
		}

		if (matchesKey(data, Key.right)) {
			this.cursor = Math.min(this.query.length, this.cursor + 1);
			return;
		}

		if (matchesKey(data, Key.backspace)) {
			if (this.cursor > 0) {
				this.query = this.query.slice(0, this.cursor - 1) + this.query.slice(this.cursor);
				this.cursor -= 1;
				this.selected = 0;
			}
			return;
		}

		if (matchesKey(data, Key.delete)) {
			if (this.cursor < this.query.length) {
				this.query = this.query.slice(0, this.cursor) + this.query.slice(this.cursor + 1);
				this.selected = 0;
			}
			return;
		}

		if (matchesKey(data, Key.ctrl("u"))) {
			this.query = "";
			this.cursor = 0;
			this.selected = 0;
			return;
		}

		if (data.length === 1 && data.charCodeAt(0) >= 32) {
			this.insertText(data);
			this.selected = 0;
		}
	}

	render(width: number): string[] {
		const innerWidth = Math.max(1, width - 2);
		const filtered = this.filteredItems;
		const selectedIndex = filtered.length === 0 ? 0 : clamp(this.selected, 0, filtered.length - 1);
		this.selected = selectedIndex;
		const lines: string[] = [];
		const border = this.theme.fg("border", "│");
		const title = this.theme.fg("accent", "⌘ Slash Palette");

		const row = (content: string) => border + padRight(truncateToWidth(content, innerWidth, "…"), innerWidth) + border;

		lines.push(this.theme.fg("border", `╭${"─".repeat(innerWidth)}╮`));
		lines.push(row(` ${title}`));
		lines.push(row(""));

		const before = this.query.slice(0, this.cursor);
		const cursorChar = this.cursor < this.query.length ? this.query[this.cursor] : " ";
		const after = this.query.slice(this.cursor + 1);
		const marker = this.focused ? CURSOR_MARKER : "";
		const queryDisplay = `${this.theme.fg("dim", " Search: ")}${before}${marker}\x1b[7m${cursorChar}\x1b[27m${after}`;
		lines.push(row(queryDisplay));
		lines.push(row(` ${this.theme.fg("dim", `${filtered.length} result${filtered.length === 1 ? "" : "s"}`)}`));
		lines.push(row(""));

		if (filtered.length === 0) {
			lines.push(row(` ${this.theme.fg("warning", "No matches")}`));
			lines.push(row(` ${this.theme.fg("dim", "Try command names, descriptions, or 'session name'")}`));
		} else {
			const maxVisible = 9;
			const start = Math.max(0, Math.min(selectedIndex - Math.floor(maxVisible / 2), filtered.length - maxVisible));
			const visible = filtered.slice(start, start + maxVisible);

			if (start > 0) {
				lines.push(row(` ${this.theme.fg("dim", `↑ ${start} more`)}`));
			}

			for (let i = 0; i < visible.length; i++) {
				const item = visible[i]!;
				const absoluteIndex = start + i;
				const isSelected = absoluteIndex === selectedIndex;
				const prefix = isSelected ? this.theme.fg("accent", " ▶ ") : "   ";
				const titleText = isSelected ? this.theme.fg("accent", item.title) : item.title;
				const kind = item.kind === "action" ? this.theme.fg("warning", "action") : this.theme.fg("dim", "slash");
				lines.push(row(`${prefix}${titleText} ${this.theme.fg("dim", `(${kind})`)}`));
			}

			if (start + visible.length < filtered.length) {
				lines.push(row(` ${this.theme.fg("dim", `↓ ${filtered.length - (start + visible.length)} more`)}`));
			}

			lines.push(row(""));
			lines.push(row(` ${this.theme.fg("dim", filtered[selectedIndex]?.subtitle ?? "")}`));
		}

		lines.push(row(""));
		lines.push(row(` ${this.theme.fg("dim", "Type to filter • ↑↓ move • Enter choose • Esc close")}`));
		lines.push(this.theme.fg("border", `╰${"─".repeat(innerWidth)}╯`));
		return lines;
	}

	invalidate(): void {}
}

async function dispatchSlashCommand(
	item: PaletteItem,
	ctx: ExtensionContext | ExtensionCommandContext,
	pi: ExtensionAPI,
): Promise<void> {
	const command = item.command;
	if (!command) return;

	const args = await ctx.ui.input(`Run /${command.name}`, "optional arguments");
	if (args == null) return;

	const draft = ctx.ui.getEditorText();
	const trimmedArgs = args.trim();
	const prompt = trimmedArgs ? `/${command.name} ${trimmedArgs}` : `/${command.name}`;

	if (ctx.isIdle()) {
		pi.sendUserMessage(prompt);
	} else {
		pi.sendUserMessage(prompt, { deliverAs: "followUp" });
	}

	if (draft) {
		ctx.ui.setEditorText(draft);
	}

	ctx.ui.notify(`Dispatched ${prompt}`, "info");
}

async function runAction(
	item: PaletteItem,
	ctx: ExtensionContext | ExtensionCommandContext,
	pi: ExtensionAPI,
): Promise<void> {
	switch (item.action) {
		case "session-name:set": {
			const current = pi.getSessionName() ?? "";
			const nextName = await ctx.ui.editor("Session name", current);
			if (nextName == null) return;
			const trimmed = nextName.trim();
			if (!trimmed) {
				pi.setSessionName("");
				ctx.ui.notify("Session name cleared", "info");
				return;
			}
			pi.setSessionName(trimmed);
			ctx.ui.notify(`Session named: ${trimmed}`, "info");
			return;
		}

		case "session-name:clear": {
			pi.setSessionName("");
			ctx.ui.notify("Session name cleared", "info");
			return;
		}

		case "session-name:show": {
			const current = pi.getSessionName();
			ctx.ui.notify(current ? `Session: ${current}` : "No session name set", "info");
			return;
		}
	}
}

async function openPalette(
	ctx: ExtensionContext | ExtensionCommandContext,
	pi: ExtensionAPI,
): Promise<void> {
	if (!ctx.hasUI) return;

	const items = buildPaletteItems(pi);
	const choice = await ctx.ui.custom<PaletteItem | undefined>(
		(_tui, theme, _keybindings, done) => new CommandPaletteOverlay(theme, items, done),
		{
			overlay: true,
			overlayOptions: {
				anchor: "top-center",
				offsetY: 1,
				width: "72%",
				minWidth: 56,
				maxHeight: "75%",
				margin: 1,
			},
		},
	);

	if (!choice) return;
	if (choice.kind === "action") {
		await runAction(choice, ctx, pi);
		return;
	}
	await dispatchSlashCommand(choice, ctx, pi);
}

export default function slashPalette(pi: ExtensionAPI): void {
	pi.registerCommand(PALETTE_COMMAND, {
		description: "Open the Ctrl+Shift+P slash palette",
		handler: async (_args, ctx) => {
			await openPalette(ctx, pi);
		},
	});

	pi.registerShortcut(PALETTE_SHORTCUT, {
		description: "Open slash palette",
		handler: async (ctx) => {
			await openPalette(ctx, pi);
		},
	});
}
