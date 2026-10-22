import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronRight,
  FolderOpen,
  Headphones,
  Music2,
  Power,
  ShieldCheck,
  X,
} from "lucide-react";
import "./first-launch.css";

const DISMISSED_KEY = "deckroom.setup.dismissed.v1";
export interface FirstLaunchProps {
  audioReady: boolean;
  onActivate: () => void | Promise<void>;
  onImport: (files: FileList) => void | Promise<void>;
  onWorkspace: (workspace: "club" | "four") => void;
  onDemo?: () => void | Promise<void>;
  defaultWorkspace?: "club" | "four";
  onDismiss?: () => void;
}

/** First-run setup never creates its own audio context; all actions use the application handlers. */
export function FirstLaunch({
  audioReady,
  onActivate,
  onImport,
  onWorkspace,
  onDemo,
  defaultWorkspace = "club",
  onDismiss,
}: FirstLaunchProps) {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY) !== "true";
    } catch {
      return true;
    }
  });
  const [workspace, setWorkspace] = useState<"club" | "four">(defaultWorkspace);
  const [busy, setBusy] = useState<"audio" | "import" | "demo" | null>(null);
  const [error, setError] = useState("");
  const [imported, setImported] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const audioSupported =
    typeof AudioContext !== "undefined" &&
    typeof AudioWorkletNode !== "undefined";
  const outputSelection =
    typeof HTMLMediaElement !== "undefined" &&
    "setSinkId" in HTMLMediaElement.prototype;
  useEffect(() => {
    if (visible && dialog.current && !dialog.current.open)
      dialog.current.showModal();
  }, [visible]);
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "true");
    } catch {
      /* The booth remains usable when browser storage is disabled. */
    }
    dialog.current?.close();
    setVisible(false);
    onDismiss?.();
  };
  const run = async (
    kind: "audio" | "import" | "demo",
    action: () => void | Promise<void>,
  ) => {
    setError("");
    setBusy(kind);
    try {
      await action();
      if (kind === "import" || kind === "demo") setImported(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(null);
    }
  };
  if (!visible) return null;
  return createPortal(
    <dialog
      ref={dialog}
      role="dialog"
      className="first-launch"
      aria-labelledby="first-launch-title"
      aria-describedby="first-launch-description"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <header className="first-launch-header">
        <span className="first-launch-wordmark">
          <span /> DECKROOM <small>FIRST SESSION</small>
        </span>
        <button
          className="first-launch-close"
          onClick={dismiss}
          aria-label="Dismiss setup"
        >
          <X size={16} />
        </button>
      </header>
      <div className="first-launch-intro">
        <span className="first-launch-eyebrow">YOUR BOOTH IS READY</span>
        <h2 id="first-launch-title">Make yourself at home.</h2>
        <p id="first-launch-description">
          Connect the audio, choose your workspace and bring your music.
          Everything runs on this device.
        </p>
      </div>
      <div className="first-launch-step">
        <span className="first-launch-step-number">01</span>
        <div className="first-launch-step-content">
          <div className="first-launch-step-heading">
            <h3>Activate audio</h3>
            <button
              autoFocus
              className={`first-launch-action ${audioReady ? "is-ready" : ""}`}
              disabled={Boolean(busy) || audioReady || !audioSupported}
              onClick={() => void run("audio", onActivate)}
            >
              {audioReady ? <Check size={12} /> : <Power size={12} />}{" "}
              {audioReady
                ? "AUDIO READY"
                : busy === "audio"
                  ? "CONNECTING…"
                  : "ACTIVATE"}
            </button>
          </div>
          <p>Your browser needs one click to enable sound.</p>
          <div className="first-launch-capability">
            <span className={audioSupported ? "supported" : "unavailable"} />
            {audioSupported
              ? "Web Audio + AudioWorklet supported"
              : "AudioWorklet unavailable in this browser"}
          </div>
          <div className="first-launch-capability">
            <Headphones size={10} />
            {outputSelection
              ? "Output device selection available in Settings"
              : "System audio output · device selection unavailable"}
          </div>
        </div>
      </div>
      <div className="first-launch-step">
        <span className="first-launch-step-number">02</span>
        <div className="first-launch-step-content">
          <div className="first-launch-step-heading">
            <h3>Choose your workspace</h3>
          </div>
          <div
            className="first-launch-workspaces"
            role="radiogroup"
            aria-label="Initial workspace"
            onKeyDown={(e) => {
              if (
                ![
                  "ArrowLeft",
                  "ArrowRight",
                  "ArrowUp",
                  "ArrowDown",
                  "Home",
                  "End",
                ].includes(e.key)
              )
                return;
              e.preventDefault();
              const next =
                e.key === "Home"
                  ? "club"
                  : e.key === "End"
                    ? "four"
                    : workspace === "club"
                      ? "four"
                      : "club";
              setWorkspace(next);
              onWorkspace(next);
              e.currentTarget
                .querySelectorAll<HTMLButtonElement>("button")
                [next === "club" ? 0 : 1]?.focus();
            }}
          >
            {(["club", "four"] as const).map((value) => (
              <button
                key={value}
                role="radio"
                tabIndex={workspace === value ? 0 : -1}
                aria-checked={workspace === value}
                className={workspace === value ? "selected" : ""}
                onClick={() => {
                  setWorkspace(value);
                  onWorkspace(value);
                }}
              >
                <span
                  className={`workspace-miniature ${value}`}
                  aria-hidden="true"
                >
                  <i />
                  <b />
                  <i />
                  {value === "four" && (
                    <>
                      <i />
                      <i />
                    </>
                  )}
                </span>
                <span>
                  <strong>{value === "club" ? "2 DECKS" : "4 DECKS"}</strong>
                  <small>
                    {value === "club"
                      ? "The club standard"
                      : "More room to perform"}
                  </small>
                </span>
                {workspace === value && <Check size={12} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="first-launch-step">
        <span className="first-launch-step-number">03</span>
        <div className="first-launch-step-content">
          <div className="first-launch-step-heading">
            <h3>Bring your music</h3>
            {imported && (
              <span className="first-launch-imported">
                <Check size={11} /> ADDED TO LIBRARY
              </span>
            )}
          </div>
          <p>Import audio files, or start with our original practice tracks.</p>
          <div className="first-launch-import-actions">
            <button
              className="first-launch-action"
              disabled={Boolean(busy)}
              onClick={() => files.current?.click()}
            >
              <FolderOpen size={12} />
              {busy === "import" ? "IMPORTING…" : "IMPORT MUSIC"}
            </button>
            {onDemo && (
              <button
                className="first-launch-demo"
                disabled={Boolean(busy)}
                onClick={() => void run("demo", onDemo)}
              >
                <Music2 size={12} />
                {busy === "demo" ? "PREPARING…" : "Load practice tracks"}
              </button>
            )}
          </div>
          <input
            hidden
            ref={files}
            type="file"
            accept="audio/*,.mp3,.wav,.flac,.m4a,.aiff,.aif,.ogg,.opus"
            multiple
            onChange={(e) => {
              const element = e.currentTarget,
                selected = element.files;
              if (selected?.length)
                void run("import", () => onImport(selected)).finally(() => {
                  element.value = "";
                });
            }}
          />
        </div>
      </div>
      {error && (
        <p className="first-launch-error" role="alert">
          {error}
        </p>
      )}
      <div className="first-launch-privacy">
        <ShieldCheck size={12} />
        <span>
          Your music stays local. No account, uploads or subscription.
        </span>
      </div>
      <footer>
        <button className="first-launch-skip" onClick={dismiss}>
          Skip setup
        </button>
        <button className="first-launch-enter" onClick={dismiss}>
          ENTER THE BOOTH <ChevronRight size={14} />
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
export default FirstLaunch;
