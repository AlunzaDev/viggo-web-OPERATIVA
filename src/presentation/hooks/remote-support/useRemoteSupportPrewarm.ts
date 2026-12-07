import { useEffect, useMemo, useRef, useState } from "react";
import { createProjectRemoteSupportSessionUrlUseCase } from "../../di/modules";
import type { ModuleEntity } from "../../../domain/entities/module.entity";
import { getRemoteSupportLinks } from "../../services/remote-support/remoteSupportPresenter";

const PREWARM_TTL_MS = 60_000;
const DESKTOP_VIEW_MODE = 11;
const TERMINAL_VIEW_MODE = 12;

type PrewarmStatus = "idle" | "warming" | "ready" | "failed";

type PrewarmCacheEntry = {
  loginUrl: string;
  expiresAt: number;
};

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

export function useRemoteSupportPrewarm(
  projectId: string,
  module: ModuleEntity | null,
  projectRemoteSupportBaseUrl = "",
) {
  const [result, setResult] = useState<{ key: string; loginUrl: string; status: PrewarmStatus }>({
    key: "",
    loginUrl: "",
    status: "idle",
  });
  const activeProjectRef = useRef("");

  const projectKey = useMemo(
    () => (projectId ? `project:${projectId}` : ""),
    [projectId],
  );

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
  const current = projectKey && result.key === projectKey ? result : null;
  const loginUrl = current?.loginUrl ?? "";
  const status: PrewarmStatus = !projectKey ? "idle" : current?.status ?? "warming";

  const desktopUrl = remoteSupportUrls.desktopUrl;
  const terminalUrl = remoteSupportUrls.terminalUrl;
  const activeUrl = desktopUrl || loginUrl;

  useEffect(() => {
    let isCancelled = false;
    activeProjectRef.current = projectKey;

    if (!projectId || !projectKey) return;

    const cached = projectPrewarmCache.get(projectKey);
    const fromCache = Boolean(cached && cached.expiresAt > Date.now());
    let promise: Promise<string>;

    if (cached && fromCache) {
      promise = Promise.resolve(cached.loginUrl);
    } else {
      promise =
        pendingProjectPrewarm.get(projectKey) ??
        createProjectLoginUrl(projectId).finally(() => {
          pendingProjectPrewarm.delete(projectKey);
        });
      pendingProjectPrewarm.set(projectKey, promise);
    }

    promise
      .then((nextLoginUrl) => {
        if (isCancelled || activeProjectRef.current !== projectKey) return;

        if (!fromCache) {
          projectPrewarmCache.set(projectKey, {
            loginUrl: nextLoginUrl,
            expiresAt: Date.now() + PREWARM_TTL_MS,
          });
        }
        setResult({ key: projectKey, loginUrl: nextLoginUrl, status: "ready" });
      })
      .catch(() => {
        if (isCancelled || activeProjectRef.current !== projectKey) return;
        setResult({ key: projectKey, loginUrl: "", status: "failed" });
      });

    return () => {
      isCancelled = true;
    };
  }, [projectId, projectKey]);

  return {
    prewarmUrl: activeUrl,
    prewarmLoginUrl: loginUrl,
    prewarmDesktopUrl: desktopUrl,
    prewarmTerminalUrl: terminalUrl,
    prewarmStatus: status,
  };
}
