/**
 * An in-memory stand-in for the parts of the `vscode` API the extension uses,
 * so its logic can run under Vitest without starting VS Code. Vitest resolves
 * every `import ... from 'vscode'` to this file (see vitest.config.mts).
 *
 * Documents keep real text with real offsets, so edits, cursor movement and
 * CRLF line endings behave like in the editor: inserted text is converted to
 * the document's line ending, and a cursor at the insert position moves to the
 * end of the inserted text.
 *
 * Tests drive and inspect it through the exported `mock` object, and call
 * `mock.reset()` before each test.
 */
import * as fs from 'fs';
import * as path from 'path';

type Listener<T> = (event: T) => unknown;

export class Disposable {
  static from(...disposables: Array<{ dispose(): unknown }>): Disposable {
    return new Disposable(() => disposables.forEach(disposable => disposable.dispose()));
  }

  constructor(private readonly callOnDispose: () => unknown) {}

  dispose(): void {
    this.callOnDispose();
  }
}

export class EventEmitter<T> {
  private readonly listeners = new Set<Listener<T>>();

  readonly event = (listener: Listener<T>, thisArgs?: unknown, disposables?: Disposable[]): Disposable => {
    const bound: Listener<T> = thisArgs ? listener.bind(thisArgs) : listener;
    this.listeners.add(bound);
    const disposable = new Disposable(() => this.listeners.delete(bound));
    disposables?.push(disposable);
    return disposable;
  };

  get listenerCount(): number {
    return this.listeners.size;
  }

  fire(event: T): void {
    [...this.listeners].forEach(listener => listener(event));
  }

  dispose(): void {
    this.listeners.clear();
  }
}

export class Position {
  constructor(readonly line: number, readonly character: number) {}

  isEqual(other: Position): boolean {
    return this.line === other.line && this.character === other.character;
  }

  isBefore(other: Position): boolean {
    return this.line < other.line || (this.line === other.line && this.character < other.character);
  }
}

export class Range {
  readonly start: Position;
  readonly end: Position;

  constructor(start: Position, end: Position) {
    [this.start, this.end] = end.isBefore(start) ? [end, start] : [start, end];
  }

  get isEmpty(): boolean {
    return this.start.isEqual(this.end);
  }
}

export class Selection extends Range {
  constructor(readonly anchor: Position, readonly active: Position) {
    super(anchor, active);
  }
}

export enum EndOfLine {
  LF = 1,
  CRLF = 2,
}

export enum StatusBarAlignment {
  Left = 1,
  Right = 2,
}

export enum ProgressLocation {
  SourceControl = 1,
  Window = 10,
  Notification = 15,
}

export enum ConfigurationTarget {
  Global = 1,
  Workspace = 2,
  WorkspaceFolder = 3,
}

export enum ViewColumn {
  Active = -1,
  Beside = -2,
  One = 1,
  Two = 2,
}

export class Uri {
  static file(fsPath: string): Uri {
    return new Uri('file', fsPath.replace(/\\/g, '/'), fsPath);
  }

  static untitled(name: string): Uri {
    return new Uri('untitled', name, name);
  }

  private constructor(readonly scheme: string, readonly path: string, readonly fsPath: string) {}

  toString(): string {
    return `${this.scheme}:${this.path}`;
  }
}

export class CancellationError extends Error {
  constructor() {
    super('Canceled');
    this.name = 'Canceled';
  }
}

export interface CancellationToken {
  isCancellationRequested: boolean;
  onCancellationRequested: (listener: Listener<void>) => Disposable;
}

export class CancellationTokenSource {
  private readonly emitter = new EventEmitter<void>();
  private cancelled = false;
  disposed = false;
  readonly token: CancellationToken;

  constructor() {
    const isCancelled = () => this.cancelled;
    this.token = {
      get isCancellationRequested(): boolean {
        return isCancelled();
      },
      onCancellationRequested: listener => {
        if (this.cancelled) {
          listener();
          return new Disposable(() => undefined);
        }
        return this.emitter.event(listener);
      },
    };
  }

  cancel(): void {
    if (!this.cancelled) {
      this.cancelled = true;
      this.emitter.fire();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.emitter.dispose();
  }
}

/* ------------------------------------------------------------------ documents */

interface Edit {
  start: number;
  end: number;
  text: string;
}

let untitledCounter = 0;

export class MockTextDocument {
  isClosed = false;
  version = 1;

  constructor(
    private text: string,
    readonly languageId: string,
    readonly uri: Uri,
    readonly eol: EndOfLine
  ) {}

  get isUntitled(): boolean {
    return this.uri.scheme === 'untitled';
  }

  get eolString(): string {
    return this.eol === EndOfLine.CRLF ? '\r\n' : '\n';
  }

  get lineCount(): number {
    return this.lines().length;
  }

  getText(range?: Range): string {
    if (!range) {
      return this.text;
    }
    return this.text.slice(this.offsetAt(range.start), this.offsetAt(range.end));
  }

  offsetAt(position: Position): number {
    const lines = this.lines();
    const line = clamp(position.line, 0, lines.length - 1);
    let offset = 0;
    for (let i = 0; i < line; i++) {
      offset += lines[i].length + this.eolString.length;
    }
    return offset + clamp(position.character, 0, lines[line].length);
  }

  positionAt(offset: number): Position {
    const lines = this.lines();
    let remaining = clamp(offset, 0, this.text.length);
    for (let line = 0; line < lines.length; line++) {
      if (remaining <= lines[line].length) {
        return new Position(line, remaining);
      }
      remaining -= lines[line].length;
      if (remaining < this.eolString.length) {
        return new Position(line, lines[line].length); // inside a CRLF: snap to the line end
      }
      remaining -= this.eolString.length;
    }
    const last = lines.length - 1;
    return new Position(last, lines[last].length);
  }

  /* Applies edits that were all made against the current text, like one `editor.edit` call. */
  applyEdits(edits: Edit[]): void {
    const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
    for (const edit of sorted) {
      const text = edit.text.replace(/\r\n|\n/g, this.eolString);
      this.text = this.text.slice(0, edit.start) + text + this.text.slice(edit.end);
    }
    this.version++;
  }

  private lines(): string[] {
    return this.text.split(this.eolString);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* Where an offset ends up after edits made against the text it points into. */
function mapOffset(offset: number, edits: Edit[]): number {
  let delta = 0;
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    const newLength = edit.text.length;
    if (offset >= edit.end) {
      delta += newLength - (edit.end - edit.start);
    } else if (offset > edit.start) {
      return edit.start + delta;
    }
  }
  return offset + delta;
}

export interface MockEditBuilder {
  insert(position: Position, text: string): void;
  delete(range: Range): void;
  replace(location: Range | Position, text: string): void;
}

export class MockTextEditor {
  selection: Selection = new Selection(new Position(0, 0), new Position(0, 0));
  viewColumn: ViewColumn = ViewColumn.One;
  readonly revealedRanges: Range[] = [];
  readonly editOptions: unknown[] = [];

  constructor(readonly document: MockTextDocument) {}

  get selections(): Selection[] {
    return [this.selection];
  }

  edit(callback: (builder: MockEditBuilder) => void, options?: unknown): Promise<boolean> {
    this.editOptions.push(options);
    if (state.failEdits || this.document.isClosed) {
      return Promise.resolve(false);
    }
    const edits: Edit[] = [];
    const offset = (position: Position) => this.document.offsetAt(position);
    callback({
      insert: (position, text) => edits.push({ start: offset(position), end: offset(position), text }),
      delete: range => edits.push({ start: offset(range.start), end: offset(range.end), text: '' }),
      replace: (location, text) => {
        const range = location instanceof Range ? location : new Range(location, location);
        edits.push({ start: offset(range.start), end: offset(range.end), text });
      },
    });
    applyToDocument(this.document, edits);
    return Promise.resolve(true);
  }

  revealRange(range: Range): void {
    this.revealedRanges.push(range);
  }

  /* Test helper: puts the cursor at `offset` (or selects `anchor`..`active`). */
  setCursor(active: number, anchor = active): void {
    this.selection = new Selection(this.document.positionAt(anchor), this.document.positionAt(active));
  }

  get cursorOffset(): number {
    return this.document.offsetAt(this.selection.active);
  }
}

function applyToDocument(document: MockTextDocument, edits: Edit[]): void {
  // Edits are given in document offsets; the inserted text grows when it is converted to CRLF.
  const normalized = edits.map(edit => ({ ...edit, text: edit.text.replace(/\r\n|\n/g, document.eolString) }));
  const cursors = state.editors
    .filter(editor => editor.document === document)
    .map(editor => ({
      editor,
      anchor: mapOffset(document.offsetAt(editor.selection.anchor), normalized),
      active: mapOffset(document.offsetAt(editor.selection.active), normalized),
    }));
  document.applyEdits(normalized);
  for (const { editor, anchor, active } of cursors) {
    editor.setCursor(active, anchor);
  }
  workspaceEvents.changeTextDocument.fire({ document, contentChanges: normalized, reason: undefined });
}

/* ------------------------------------------------------------------ status bar */

export class MockStatusBarItem {
  text = '';
  tooltip: string | undefined;
  command: string | undefined;
  visible = false;
  disposed = false;

  constructor(readonly alignment: StatusBarAlignment, readonly priority: number | undefined) {}

  show(): void {
    this.visible = true;
  }

  hide(): void {
    this.visible = false;
  }

  dispose(): void {
    this.disposed = true;
    this.visible = false;
  }
}

/* ------------------------------------------------------------------ state */

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
const MANIFEST_DEFAULTS = new Map<string, unknown>(
  Object.entries(packageJson.contributes.configuration.properties as Record<string, { default: unknown }>).map(
    ([key, schema]) => [key, schema.default]
  )
);

interface ExecutedCommand {
  id: string;
  args: unknown[];
}

interface State {
  editors: MockTextEditor[];
  activeEditor: MockTextEditor | undefined;
  documents: MockTextDocument[];
  commands: Map<string, (...args: unknown[]) => unknown>;
  executed: ExecutedCommand[];
  context: Map<string, unknown>;
  settings: Map<string, unknown>;
  useManifestDefaults: boolean;
  clipboard: string;
  statusBarItems: MockStatusBarItem[];
  statusBarMessages: Array<{ text: string; timeout: number | undefined }>;
  info: string[];
  warnings: string[];
  errors: string[];
  progress: Array<{ options: unknown; source: CancellationTokenSource }>;
  workspaceFolders: Array<{ uri: Uri; name: string; index: number }> | undefined;
  failEdits: boolean;
  defaultEol: EndOfLine;
}

function initialState(): State {
  return {
    editors: [],
    activeEditor: undefined,
    documents: [],
    commands: new Map(),
    executed: [],
    context: new Map(),
    settings: new Map(),
    useManifestDefaults: true,
    clipboard: '',
    statusBarItems: [],
    statusBarMessages: [],
    info: [],
    warnings: [],
    errors: [],
    progress: [],
    workspaceFolders: undefined,
    failEdits: false,
    defaultEol: EndOfLine.LF,
  };
}

let state: State = initialState();

const windowEvents = {
  changeActiveTextEditor: new EventEmitter<MockTextEditor | undefined>(),
};

const workspaceEvents = {
  changeTextDocument: new EventEmitter<{ document: MockTextDocument; contentChanges: unknown[]; reason: undefined }>(),
  closeTextDocument: new EventEmitter<MockTextDocument>(),
  changeConfiguration: new EventEmitter<{ affectsConfiguration(section: string): boolean }>(),
};

function setActiveEditor(editor: MockTextEditor | undefined): void {
  if (state.activeEditor !== editor) {
    state.activeEditor = editor;
    windowEvents.changeActiveTextEditor.fire(editor);
  }
}

function closeEditor(editor: MockTextEditor): void {
  state.editors = state.editors.filter(other => other !== editor);
  if (!state.editors.some(other => other.document === editor.document)) {
    editor.document.isClosed = true;
    state.documents = state.documents.filter(document => document !== editor.document);
    workspaceEvents.closeTextDocument.fire(editor.document);
  }
  if (state.activeEditor === editor) {
    setActiveEditor(state.editors[state.editors.length - 1]);
  }
}

function createDocument(content: string, languageId: string, uri: Uri, eol?: EndOfLine): MockTextDocument {
  const lineEnding = eol ?? (content.includes('\r\n') ? EndOfLine.CRLF : state.defaultEol);
  const text = content.replace(/\r\n|\n/g, lineEnding === EndOfLine.CRLF ? '\r\n' : '\n');
  const document = new MockTextDocument(text, languageId, uri, lineEnding);
  state.documents.push(document);
  return document;
}

/* Built-in commands of VS Code that the extension falls back to. */
const BUILT_IN_COMMANDS: Record<string, (...args: never[]) => unknown> = {
  setContext: (key: string, value: unknown) => {
    state.context.set(key, value);
  },
  deleteLeft: () => {
    const editor = state.activeEditor;
    if (!editor) {
      return;
    }
    const { document, selection } = editor;
    if (!selection.isEmpty) {
      return editor.edit(builder => builder.delete(selection));
    }
    const offset = document.offsetAt(selection.active);
    if (offset === 0) {
      return;
    }
    const before = document.getText(new Range(document.positionAt(offset - 2), selection.active));
    const length = before === '\r\n' ? 2 : 1;
    return editor.edit(builder => builder.delete(new Range(document.positionAt(offset - length), selection.active)));
  },
  'default:type': (args: { text: string }) => {
    const editor = state.activeEditor;
    return editor?.edit(builder => builder.replace(editor.selection, args.text));
  },
  'workbench.action.revertAndCloseActiveEditor': () => {
    if (state.activeEditor) {
      closeEditor(state.activeEditor);
    }
  },
  'workbench.action.closeAllEditors': () => {
    [...state.editors].forEach(closeEditor);
  },
};

/* ------------------------------------------------------------------ API namespaces */

export const window = {
  get activeTextEditor(): MockTextEditor | undefined {
    return state.activeEditor;
  },

  get visibleTextEditors(): MockTextEditor[] {
    return [...state.editors];
  },

  onDidChangeActiveTextEditor: windowEvents.changeActiveTextEditor.event,

  createStatusBarItem(alignment = StatusBarAlignment.Left, priority?: number): MockStatusBarItem {
    const item = new MockStatusBarItem(alignment, priority);
    state.statusBarItems.push(item);
    return item;
  },

  setStatusBarMessage(text: string, timeout?: number): Disposable {
    state.statusBarMessages.push({ text, timeout });
    return new Disposable(() => undefined);
  },

  showInformationMessage(message: string): Promise<undefined> {
    state.info.push(message);
    return Promise.resolve(undefined);
  },

  showWarningMessage(message: string): Promise<undefined> {
    state.warnings.push(message);
    return Promise.resolve(undefined);
  },

  showErrorMessage(message: string): Promise<undefined> {
    state.errors.push(message);
    return Promise.resolve(undefined);
  },

  showTextDocument(document: MockTextDocument, columnOrOptions?: unknown): Promise<MockTextEditor> {
    let editor = state.editors.find(other => other.document === document);
    if (!editor) {
      editor = new MockTextEditor(document);
      if (typeof columnOrOptions === 'number') {
        editor.viewColumn = columnOrOptions;
      }
      state.editors.push(editor);
    }
    setActiveEditor(editor);
    return Promise.resolve(editor);
  },

  withProgress<T>(
    options: unknown,
    task: (progress: { report(value: unknown): void }, token: CancellationToken) => Promise<T>
  ): Promise<T> {
    const source = new CancellationTokenSource();
    state.progress.push({ options, source });
    return Promise.resolve(task({ report: () => undefined }, source.token));
  },
};

export const workspace = {
  getConfiguration(section?: string) {
    const fullKey = (key: string) => (section ? `${section}.${key}` : key);
    return {
      get<T>(key: string, defaultValue?: T): T | undefined {
        const name = fullKey(key);
        if (state.settings.has(name)) {
          return state.settings.get(name) as T;
        }
        if (state.useManifestDefaults && MANIFEST_DEFAULTS.has(name)) {
          return MANIFEST_DEFAULTS.get(name) as T;
        }
        return defaultValue;
      },
      has(key: string): boolean {
        return state.settings.has(fullKey(key)) || MANIFEST_DEFAULTS.has(fullKey(key));
      },
      update(key: string, value: unknown): Promise<void> {
        mock.setSetting(fullKey(key), value);
        return Promise.resolve();
      },
    };
  },

  get workspaceFolders() {
    return state.workspaceFolders;
  },

  get textDocuments(): MockTextDocument[] {
    return [...state.documents];
  },

  onDidChangeTextDocument: workspaceEvents.changeTextDocument.event,
  onDidCloseTextDocument: workspaceEvents.closeTextDocument.event,
  onDidChangeConfiguration: workspaceEvents.changeConfiguration.event,

  openTextDocument(options: { language?: string; content?: string } = {}): Promise<MockTextDocument> {
    const uri = Uri.untitled(`Untitled-${++untitledCounter}`);
    return Promise.resolve(createDocument(options.content ?? '', options.language ?? 'plaintext', uri));
  },

  getWorkspaceFolder(uri: Uri) {
    return state.workspaceFolders?.find(folder => uri.path.startsWith(folder.uri.path + '/'));
  },

  asRelativePath(pathOrUri: Uri | string): string {
    const uriPath = typeof pathOrUri === 'string' ? pathOrUri : pathOrUri.path;
    const folder = state.workspaceFolders?.find(other => uriPath.startsWith(other.uri.path + '/'));
    return folder ? uriPath.slice(folder.uri.path.length + 1) : uriPath;
  },
};

export const commands = {
  registerCommand(id: string, handler: (...args: never[]) => unknown): Disposable {
    if (state.commands.has(id)) {
      throw new Error(`command '${id}' already exists`);
    }
    state.commands.set(id, handler as (...args: unknown[]) => unknown);
    return new Disposable(() => state.commands.delete(id));
  },

  executeCommand<T = unknown>(id: string, ...args: unknown[]): Promise<T> {
    state.executed.push({ id, args });
    const handler = state.commands.get(id) ?? (BUILT_IN_COMMANDS[id] as ((...args: unknown[]) => unknown) | undefined);
    try {
      return Promise.resolve(handler?.(...args) as T);
    } catch (error) {
      return Promise.reject(error);
    }
  },

  getCommands(): Promise<string[]> {
    return Promise.resolve([...state.commands.keys()]);
  },
};

export const env = {
  clipboard: {
    readText: (): Promise<string> => Promise.resolve(state.clipboard),
    writeText: (text: string): Promise<void> => {
      state.clipboard = text;
      return Promise.resolve();
    },
  },
};

/* ------------------------------------------------------------------ test helpers */

export const mock = {
  get state(): State {
    return state;
  },

  /* Forgets every editor, command, setting, message and listener. */
  reset(): void {
    state = initialState();
    Object.values(windowEvents).forEach(emitter => emitter.dispose());
    Object.values(workspaceEvents).forEach(emitter => emitter.dispose());
  },

  /* Opens a file in a new editor, makes it the active one and puts the cursor at its end. */
  async openEditor(
    content = '',
    languageId = 'plaintext',
    { eol, fsPath }: { eol?: EndOfLine; fsPath?: string } = {}
  ): Promise<MockTextEditor> {
    const uri = fsPath ? Uri.file(fsPath) : Uri.untitled(`Untitled-${++untitledCounter}`);
    const document = createDocument(content, languageId, uri, eol);
    const editor = await window.showTextDocument(document);
    editor.setCursor(document.getText().length);
    return editor;
  },

  setActiveEditor,
  closeEditor,

  setSetting(name: string, value: unknown): void {
    if (value === undefined) {
      state.settings.delete(name);
    } else {
      state.settings.set(name, value);
    }
    workspaceEvents.changeConfiguration.fire({
      affectsConfiguration: section => name === section || name.startsWith(section + '.'),
    });
  },

  setWorkspaceFolders(...fsPaths: string[]): void {
    state.workspaceFolders = fsPaths.map((fsPath, index) => ({
      uri: Uri.file(fsPath),
      name: path.basename(fsPath),
      index,
    }));
  },

  /* Ids of the commands run so far, optionally only the ones starting with `prefix`. */
  executedIds(prefix = ''): string[] {
    return state.executed.map(command => command.id).filter(id => id.startsWith(prefix));
  },

  context(key: string): unknown {
    return state.context.get(key);
  },

  get manifestDefaults(): ReadonlyMap<string, unknown> {
    return MANIFEST_DEFAULTS;
  },

  get listenerCounts() {
    return {
      changeActiveTextEditor: windowEvents.changeActiveTextEditor.listenerCount,
      changeTextDocument: workspaceEvents.changeTextDocument.listenerCount,
      closeTextDocument: workspaceEvents.closeTextDocument.listenerCount,
      changeConfiguration: workspaceEvents.changeConfiguration.listenerCount,
    };
  },
};
