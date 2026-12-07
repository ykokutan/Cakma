export type AppToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface AppToastAction {
  label: string;
  onClick: () => void;
}

export interface AppToastOptions {
  action?: AppToastAction;
  durationMs?: number;
}

export interface ToastHistoryItem {
  id: string;
  message: string;
  variant: AppToastVariant;
  createdAt: string;
  read: boolean;
}

export interface AppConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface AppPromptOptions {
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ToastHandler = (message: string, variant: AppToastVariant, options?: AppToastOptions) => void;
type ConfirmHandler = (options: AppConfirmOptions) => Promise<boolean>;
type PromptHandler = (options: AppPromptOptions) => Promise<string | null>;

let toastHandler: ToastHandler | null = null;
let confirmHandler: ConfirmHandler | null = null;
let promptHandler: PromptHandler | null = null;

const MAX_TOAST_HISTORY = 50;
let toastHistory: ToastHistoryItem[] = [];
const historyListeners = new Set<(items: ToastHistoryItem[]) => void>();

function notifyHistoryListeners(): void {
  const snapshot = [...toastHistory];
  historyListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {}
  });
}

export function getToastHistory(): ToastHistoryItem[] {
  return [...toastHistory];
}

export function markAllToastsRead(): void {
  let changed = false;
  toastHistory = toastHistory.map((item) => {
    if (item.read) return item;
    changed = true;
    return { ...item, read: true };
  });
  if (changed) notifyHistoryListeners();
}

export function clearToastHistory(): void {
  if (toastHistory.length === 0) return;
  toastHistory = [];
  notifyHistoryListeners();
}

export function subscribeToastHistory(listener: (items: ToastHistoryItem[]) => void): () => void {
  historyListeners.add(listener);
  return () => {
    historyListeners.delete(listener);
  };
}

/** Register active UI host handlers (called by `<AppDialogHost />`). */
export function registerAppDialogHandlers(handlers: {
  toast: ToastHandler;
  confirm: ConfirmHandler;
  prompt: PromptHandler;
}): () => void {
  toastHandler = handlers.toast;
  confirmHandler = handlers.confirm;
  promptHandler = handlers.prompt;
  return () => {
    if (toastHandler === handlers.toast) toastHandler = null;
    if (confirmHandler === handlers.confirm) confirmHandler = null;
    if (promptHandler === handlers.prompt) promptHandler = null;
  };
}

/** Display a non-blocking in-app toast notification and record it into session history. */
export function appToast(
  message: string,
  variant: AppToastVariant = 'info',
  options?: AppToastOptions
): void {
  const entry: ToastHistoryItem = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    message,
    variant,
    createdAt: new Date().toISOString(),
    read: false,
  };
  toastHistory = [entry, ...toastHistory].slice(0, MAX_TOAST_HISTORY);
  notifyHistoryListeners();

  if (toastHandler) {
    toastHandler(message, variant, options);
  }
}

/** Open an accessible in-app confirmation modal returning `true` or `false`. */
export function appConfirm(options: string | AppConfirmOptions): Promise<boolean> {
  const opts: AppConfirmOptions =
    typeof options === 'string' ? { message: options } : options;
  if (confirmHandler) {
    return confirmHandler(opts);
  }
  return Promise.resolve(false);
}

/** Open an in-app text input modal returning entered text or `null` if cancelled. */
export function appPrompt(options: AppPromptOptions): Promise<string | null> {
  if (promptHandler) {
    return promptHandler(options);
  }
  return Promise.resolve(null);
}
