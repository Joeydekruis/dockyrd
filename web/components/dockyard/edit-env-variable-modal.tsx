"use client";

import { useEffect, useState } from "react";
import type { NewEnvVariable } from "@/components/dockyard/add-env-variable-modal";
import { Button } from "@/components/dockyard/ui/button";
import { Field } from "@/components/dockyard/ui/field";
import { Modal } from "@/components/dockyard/ui/modal";
import { Switch } from "@/components/dockyard/ui/switch";
import {
  ENV_VAR_SCOPE_OPTIONS,
  type EnvVarScope,
  envVarScopeFlags,
  envVarScopeOf,
} from "@/lib/env-var-ref";

export type EditableEnvVariable = {
  key: string;
  value: string;
  is_secret: boolean;
  at_build: boolean;
  at_runtime: boolean;
};

type EditEnvVariableModalProps = {
  variable: EditableEnvVariable | null;
  onClose: () => void;
  onSave: (entry: NewEnvVariable) => Promise<void>;
};

/** Edits one existing variable. The key is fixed; value, secret flag and scope can change. */
export function EditEnvVariableModal({
  variable,
  onClose,
  onSave,
}: EditEnvVariableModalProps) {
  const [value, setValue] = useState("");
  const [isSecret, setIsSecret] = useState(false);
  const [scope, setScope] = useState<EnvVarScope>("runtime");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!variable) return;
    setValue(variable.value);
    setIsSecret(variable.is_secret);
    setScope(envVarScopeOf(variable));
    setError(null);
  }, [variable]);

  async function submit() {
    if (!variable) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({
        key: variable.key,
        value,
        is_secret: isSecret,
        ...envVarScopeFlags(scope),
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save variable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={variable !== null}
      title={variable ? `Edit ${variable.key}` : "Edit variable"}
      description="Changes apply on the next deployment."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={busy}
            className="min-w-[8.5rem]"
            onClick={() => void submit()}
          >
            Save
          </Button>
        </>
      }
    >
      {error ? (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-4 space-y-4">
        <Field label="Key" value={variable?.key ?? ""} disabled readOnly />
        <Field
          label="Value"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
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
            {ENV_VAR_SCOPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <Switch
          label="Treat as secret"
          checked={isSecret}
          onChange={setIsSecret}
        />
      </div>
    </Modal>
  );
}
