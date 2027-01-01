"use client";

import { Eye, EyeOff, Link2 } from "lucide-react";
import { useMemo, useState } from "react";
import { AddConnectionModal } from "@/components/dockyard/add-connection-modal";
import {
  AddEnvVariableModal,
  type NewEnvVariable,
} from "@/components/dockyard/add-env-variable-modal";
import {
  type EditableEnvVariable,
  EditEnvVariableModal,
} from "@/components/dockyard/edit-env-variable-modal";
import { PendingEnvRedeployBanner } from "@/components/dockyard/pending-env-redeploy-banner";
import { Button } from "@/components/dockyard/ui/button";
import { Chip } from "@/components/dockyard/ui/chip";
import { ConfirmDialog } from "@/components/dockyard/ui/confirm-dialog";
import { RevealableCopyField } from "@/components/dockyard/ui/revealable-copy-field";
import type { Service, ServiceVariable } from "@/lib/api";
import {
  ENV_VAR_SCOPE_OPTIONS,
  type EnvVarScope,
  envVarScopeOf,
  hasPendingEnvRedeploy,
  isBrokenEnvRef,
  parseEnvVarRef,
} from "@/lib/env-var-ref";
import {
  RESOURCE_DETAIL_CARD,
  resourceDetailCardStyle,
} from "@/lib/resource-detail-page";

type ApplicationEnvironmentTabProps = {
  service: Service;
  variables: ServiceVariable[];
  linkedSlugs: ReadonlySet<string>;
  liveDeploymentAt?: number;
  revealedSecrets: boolean;
  onToggleRevealSecrets: () => void;
  onAddVariables: (
    entries: {
      key: string;
      value: string;
      is_secret: boolean;
      at_build: boolean;
      at_runtime: boolean;
    }[],
  ) => Promise<void>;
  onChangeScope: (key: string, scope: EnvVarScope) => Promise<void>;
  onUpdateVariable: (entry: NewEnvVariable) => Promise<void>;
  onDeleteVariable: (key: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onDeploy?: () => void;
  deployBusy?: boolean;
  bannerDismissed?: boolean;
  onDismissBanner?: () => void;
};

export function ApplicationEnvironmentTab({
  service,
  variables,
  linkedSlugs,
  liveDeploymentAt,
  revealedSecrets,
  onToggleRevealSecrets,
  onAddVariables,
  onChangeScope,
  onUpdateVariable,
  onDeleteVariable,
  onRefresh,
  onDeploy,
  deployBusy,
  bannerDismissed,
  onDismissBanner,
}: ApplicationEnvironmentTabProps) {
  const [addVarOpen, setAddVarOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [rowReveal, setRowReveal] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<EditableEnvVariable | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setRowError(null);
    try {
      await onDeleteVariable(deleting);
      setDeleting(null);
    } catch (e) {
      setRowError(e instanceof Error ? e.message : "Could not delete variable");
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  const showBanner = useMemo(
    () =>
      !bannerDismissed &&
      hasPendingEnvRedeploy({
        variables,
        linkedSlugs,
        serviceUpdatedAt: service.updated_at,
        liveDeploymentAt,
      }),
    [
      bannerDismissed,
      linkedSlugs,
      liveDeploymentAt,
      service.updated_at,
      variables,
    ],
  );

  return (
    <section className={RESOURCE_DETAIL_CARD} style={resourceDetailCardStyle()}>
      {showBanner ? (
        <div className="mb-6">
          <PendingEnvRedeployBanner
            onDeploy={onDeploy}
            deployBusy={deployBusy}
            onDismiss={onDismissBanner}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Environment variables
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--muted-text)" }}>
            Available to every process. Changes apply on the next deployment.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            iconLeft={revealedSecrets ? EyeOff : Eye}
            onClick={onToggleRevealSecrets}
          >
            {revealedSecrets ? "Hide secrets" : "Reveal secrets"}
          </Button>
          <Button type="button" onClick={() => setAddVarOpen(true)}>
            Add variable
          </Button>
        </div>
      </div>

      <div
        className="mt-4 hidden border-b py-2.5 text-[11px] font-medium uppercase tracking-widest md:grid md:grid-cols-[minmax(120px,1fr)_80px_120px_minmax(0,2fr)_auto]"
        style={{ borderColor: "var(--border)", color: "var(--muted-text)" }}
      >
        <span>Key</span>
        <span>Kind</span>
        <span>Scope</span>
        <span>Value</span>
        <span className="text-right sr-only">Actions</span>
      </div>

      <ul className="mt-0 list-none p-0">
        {variables.map((v) => {
          const ref = v.value ? parseEnvVarRef(v.value) : null;
          const broken = isBrokenEnvRef(v.value, linkedSlugs);
          const revealed = v.is_secret
            ? revealedSecrets || rowReveal[v.key]
            : true;
          const canCopy = Boolean(v.value) && (!v.is_secret || revealed);
          return (
            <li
              key={v.key}
              className="border-t py-4 first:border-t-0 md:grid md:grid-cols-[minmax(120px,1fr)_80px_160px_minmax(0,2fr)_auto] md:items-center md:gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span
                className="font-mono text-[13px] font-semibold"
                style={{ color: "var(--ink-navy)" }}
              >
                {v.key}
              </span>
              <span
                className="mt-2 text-[13px] md:mt-0"
                style={{ color: "var(--muted-text)" }}
              >
                {v.is_secret ? "Secret" : "Plain"}
              </span>
              <select
                className="field-input mt-1 w-full text-[13px] md:mt-0"
                aria-label={`Scope for ${v.key}`}
                value={envVarScopeOf(v)}
                onChange={(e) =>
                  void onChangeScope(v.key, e.target.value as EnvVarScope)
                }
              >
                {ENV_VAR_SCOPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <div className="mt-2 min-w-0 md:mt-0">
                <RevealableCopyField
                  displayValue={v.value ?? ""}
                  copyValue={v.value ?? ""}
                  copyLabel={`Copy ${v.key}`}
                  copyMessage={`Copied ${v.key}`}
                  canCopy={canCopy}
                  revealable={v.is_secret}
                  revealed={revealed}
                  onToggleReveal={() =>
                    setRowReveal((prev) => ({
                      ...prev,
                      [v.key]: !prev[v.key],
                    }))
                  }
                  revealLabel={`Show ${v.key}`}
                  hideLabel={`Hide ${v.key}`}
                />
                <div className="mt-2 flex flex-wrap gap-1">
                  {v.link_id ? <Chip>via link</Chip> : null}
                  {ref ? (
                    <Chip>
                      <Link2 className="mr-1 inline size-3" aria-hidden />
                      {ref.slug} · {ref.key}
                    </Chip>
                  ) : null}
                  {broken ? <Chip>Not linked</Chip> : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2 md:mt-0">
                {broken ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConnectOpen(true)}
                  >
                    Connect
                  </Button>
                ) : null}
                {v.link_id ? null : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={`Edit ${v.key}`}
                      onClick={() =>
                        setEditing({
                          key: v.key,
                          value: v.value ?? "",
                          is_secret: v.is_secret,
                          at_build: v.at_build,
                          at_runtime: v.at_runtime,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={`Delete ${v.key}`}
                      onClick={() => setDeleting(v.key)}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {variables.length === 0 ? (
        <p
          className="py-8 text-center text-sm"
          style={{ color: "var(--muted-text)" }}
        >
          No environment variables yet.
        </p>
      ) : null}

      {rowError ? (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {rowError}
        </p>
      ) : null}

      <AddEnvVariableModal
        open={addVarOpen}
        existingKeys={variables.map((v) => v.key)}
        onClose={() => setAddVarOpen(false)}
        onAdd={onAddVariables}
      />

      <EditEnvVariableModal
        variable={editing}
        onClose={() => setEditing(null)}
        onSave={onUpdateVariable}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete ${deleting}?` : "Delete variable?"}
        description="The variable is removed on the next deployment."
        confirmLabel={deleteBusy ? "Deleting…" : "Delete"}
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />

      <AddConnectionModal
        open={connectOpen}
        onOpenChange={setConnectOpen}
        serviceId={service.id}
        onCreated={() => void onRefresh()}
      />
    </section>
  );
}
