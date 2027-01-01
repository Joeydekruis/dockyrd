"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/dockyard/ui/button";
import { Field } from "@/components/dockyard/ui/field";
import { Modal } from "@/components/dockyard/ui/modal";
import { Switch } from "@/components/dockyard/ui/switch";
import { Tabs } from "@/components/dockyard/ui/tabs";
import {
  ENV_VAR_SCOPE_OPTIONS,
  type EnvVarScope,
  envVarScopeFlags,
} from "@/lib/env-var-ref";
import { parseEnvPaste } from "@/lib/parse-env";

export type NewEnvVariable = {
  key: string;
  value: string;
  is_secret: boolean;
  at_build: boolean;
  at_runtime: boolean;
};

const ALL_SCOPES: EnvVarScope[] = ["runtime", "build", "both"];

type AddEnvVariableModalProps = {
  open: boolean;
  existingKeys: string[];
  /** Scopes offered in the picker; the first one is preselected. */
  scopes?: EnvVarScope[];
  onClose: () => void;
  onAdd: (entries: NewEnvVariable[]) => void | Promise<void>;
};

export function AddEnvVariableModal({
  open,
  existingKeys,
  scopes = ALL_SCOPES,
  onClose,
  onAdd,
}: AddEnvVariableModalProps) {
  const [mode, setMode] = useState<"single" | "paste">("single");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [isSecret, setIsSecret] = useState(false);
  const [scope, setScope] = useState<EnvVarScope>(scopes[0]);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existing = useMemo(
    () => new Set(existingKeys.map((k) => k.toUpperCase())),
    [existingKeys],
  );

  function reset() {
    setKey("");
    setValue("");
    setIsSecret(false);
    setScope(scopes[0]);
    setPaste("");
    setError(null);
    setMode("single");
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function submitSingle() {
    const k = key.trim().toUpperCase();
    if (!k) {
      setError("Key is required.");
      return;
    }
    if (existing.has(k)) {
      setError(`Variable ${k} already exists.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAdd([
        {
          key: k,
          value,
          is_secret: isSecret,
          ...envVarScopeFlags(scope),
        },
      ]);
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save variable");
    } finally {
      setBusy(false);
    }
  }

  async function submitPaste() {
    const parsed = parseEnvPaste(paste);
    if (parsed.length === 0) {
      setError("No valid KEY=VALUE lines found.");
      return;
    }
    const fresh = parsed.filter((p) => !existing.has(p.key));
    if (fresh.length === 0) {
      setError("All keys in the paste already exist.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAdd(
        fresh.map((p) => ({
          key: p.key,
          value: p.value,
          is_secret: p.isSecret,
          ...envVarScopeFlags(scope),
        })),
      );
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save variables");
    } finally {
      setBusy(false);
    }
  }

  const previewCount =
    mode === "paste"
      ? parseEnvPaste(paste).filter((p) => !existing.has(p.key)).length
      : 0;

  const scopeField = (
    <label className="flex flex-col gap-1 text-sm">
      <span
        className="font-mono text-[11px] uppercase tracking-widest"
        style={{ color: "var(--muted-text)" }}
      >
        Scope
      </span>
      <select
        className="field-input w-full"
        value={scope}
        onChange={(e) => setScope(e.target.value as EnvVarScope)}
      >
        {ENV_VAR_SCOPE_OPTIONS.filter((o) => scopes.includes(o.value)).map(
          (o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </label>
  );

  return (
    <Modal
      open={open}
      title="Add variable"
      description={
        scopes.includes("runtime")
          ? "Runtime variables are set on the running container. Build variables are available while the image is built."
          : "Build-time variables are injected during the static site build."
      }
      onClose={handleClose}
      size="lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={busy}
            className="min-w-[8.5rem]"
            onClick={() =>
              void (mode === "single" ? submitSingle() : submitPaste())
            }
          >
            {mode === "paste" && previewCount > 1
              ? `Add ${previewCount} variables`
              : "Add variable"}
          </Button>
        </>
      }
    >
      <Tabs
        activeId={mode}
        onChange={(id) => {
          setMode(id as "single" | "paste");
          setError(null);
        }}
        tabs={[
          { id: "single", label: "Single variable" },
          { id: "paste", label: "Paste .env" },
        ]}
      />
      {error ? (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      {mode === "single" ? (
        <div className="mt-4 space-y-4">
          <Field
            label="Key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="PUBLIC_API_URL"
          />
          <Field
            label="Value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://api.example.com"
          />
          {scopeField}
          <Switch
            label="Treat as secret"
            checked={isSecret}
            onChange={setIsSecret}
          />
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {scopeField}
          <label className="flex flex-col gap-1 text-sm">
            <span
              className="font-mono text-[11px] uppercase tracking-widest"
              style={{ color: "var(--muted-text)" }}
            >
              .env contents
            </span>
            <textarea
              className="field-input min-h-[160px] w-full font-mono text-[13px]"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={
                "PUBLIC_API_URL=https://api.example.com\nCMS_TOKEN=secret"
              }
            />
          </label>
          {previewCount > 0 ? (
            <p className="text-[13px]" style={{ color: "var(--muted-text)" }}>
              {previewCount} new variable{previewCount === 1 ? "" : "s"} will be
              added.
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
