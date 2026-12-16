import { useMemo } from "react";
import { createProjectRemoteSupportSessionUrlUseCase } from "../../di/modules";
import type { ModuleEntity } from "../../../domain/entities/module.entity";
import { getRemoteSupportLinks } from "../../services/remote-support/remoteSupportPresenter";
import { useAsyncResource } from "../shared/useAsyncResource";

const PREWARM_TTL_MS = 60_000;
const DESKTOP_VIEW_MODE = 11;
const TERMINAL_VIEW_MODE = 12;

type PrewarmStatus = "idle" | "warming" | "ready" | "failed";

type PrewarmCacheEntry = {
  loginUrl: string;
  expiresAt: number;
};

// Kept across pages on purpose: a login URL reused within its lifetime keeps the MeshCentral session warm.
const projectPrewarmCache = new Map<string, PrewarmCacheEntry>();
const pendingProjectPrewarm = new Map<string, Promise<string>>();

export const toEmbeddedMeshCentralUrl = (value: string) => {
  if (!value) return "";

  try {
    const url = new URL(value);
    return `/meshcentral${url.pathname}${url.search}${url.hash}`;
  } catch {
    return value;
  }
};

const isRemoteSupportReady = (module: ModuleEntity | null) =>
  Boolean(module?.remoteSupport?.enabled && module.remoteSupport.deviceId);

const createProjectLoginUrl = async (projectId: string) => {
  const session = await createProjectRemoteSupportSessionUrlUseCase.execute(projectId);
  return toEmbeddedMeshCentralUrl(session.loginUrl || session.url);
};

const getProjectLoginUrl = (projectId: string, projectKey: string) => {
  const cached = projectPrewarmCache.get(projectKey);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.loginUrl);

  const pending =
    pendingProjectPrewarm.get(projectKey) ??
    createProjectLoginUrl(projectId)
      .then((loginUrl) => {
        projectPrewarmCache.set(projectKey, { loginUrl, expiresAt: Date.now() + PREWARM_TTL_MS });
        return loginUrl;
      })
      .finally(() => {
        pendingProjectPrewarm.delete(projectKey);
      });
  pendingProjectPrewarm.set(projectKey, pending);
  return pending;
};

export function useRemoteSupportPrewarm(
  projectId: string,
  module: ModuleEntity | null,
  projectRemoteSupportBaseUrl = "",
) {
  const projectKey = projectId ? `project:${projectId}` : "";
  const prewarm = useAsyncResource(projectKey || null, () => getProjectLoginUrl(projectId, projectKey));

  const remoteSupportUrls = useMemo(() => {
    if (!isRemoteSupportReady(module)) {
      return { desktopUrl: "", terminalUrl: "" };
    }

    const links = getRemoteSupportLinks(module?.remoteSupport, {
      inheritedBaseUrl: projectRemoteSupportBaseUrl,
    });
    const desktopLink = links.find((link) => link.viewMode === DESKTOP_VIEW_MODE);
    const terminalLink = links.find((link) => link.viewMode === TERMINAL_VIEW_MODE);

    return {
      desktopUrl: toEmbeddedMeshCentralUrl(desktopLink?.url ?? ""),
      terminalUrl: toEmbeddedMeshCentralUrl(terminalLink?.url ?? ""),
    };
  }, [module, projectRemoteSupportBaseUrl]);

  // Until the session for the current project arrives, the hook reports it as warming up.
  let status: PrewarmStatus = "ready";
  if (!projectKey) status = "idle";
  else if (prewarm.loading) status = "warming";
  else if (prewarm.error !== undefined) status = "failed";
  const loginUrl = status === "ready" ? prewarm.data ?? "" : "";

  const desktopUrl = remoteSupportUrls.desktopUrl;
  const terminalUrl = remoteSupportUrls.terminalUrl;
  const activeUrl = desktopUrl || loginUrl;

  return {
    prewarmUrl: activeUrl,
    prewarmLoginUrl: loginUrl,
    prewarmDesktopUrl: desktopUrl,
    prewarmTerminalUrl: terminalUrl,
    prewarmStatus: status,
  };
}
