import { render, renderHook, screen, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ViggoFeedbackProvider } from "@alunzadev/viggo-ui";
import type { ReactElement, ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AuthUserEntity } from "../domain/entities/auth-user.entity";
import { browserStorage, storageKeys } from "../infrastructure/storage/browserStorage";
import { AuthProvider } from "../presentation/context/auth/AuthProvider";
import { PageTitleProvider } from "../presentation/context/page-title/PageTitleContext";
import { dialogs } from "./dialogs";
import { LocationProbe } from "./LocationProbe";

export type ProvidersOptions = {
  /** Initial URL. */
  route?: string;
  /** Route pattern for screens that read params (e.g. "/projects/:id"). */
  path?: string;
  /** Signed-in user; null or omitted means no session. */
  auth?: AuthUserEntity | null;
};

export const TEST_TOKEN = "test-token";

// AuthProvider reads the session from storage when it mounts, as in the browser.
const seedSession = (user: AuthUserEntity | null) => {
  browserStorage.local.remove(storageKeys.authToken);
  browserStorage.local.remove(storageKeys.authUser);
  if (!user) return;
  browserStorage.local.set(storageKeys.authToken, TEST_TOKEN);
  browserStorage.local.set(storageKeys.authUser, JSON.stringify(user));
};

const buildWrapper = ({ route = "/", path }: ProvidersOptions) =>
  function Providers({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={[route]}>
        <ViggoFeedbackProvider notify={dialogs.showViggoToast}>
          <AuthProvider>
            <PageTitleProvider>
              {path ? (
                <Routes>
                  <Route path={path} element={children} />
                  <Route path="*" element={null} />
                </Routes>
              ) : (
                children
              )}
              <LocationProbe />
            </PageTitleProvider>
          </AuthProvider>
        </ViggoFeedbackProvider>
      </MemoryRouter>
    );
  };

/** Mounts a screen with router, session and page title; `user` types and clicks. */
export function renderWithProviders(
  ui: ReactElement,
  options: ProvidersOptions & Omit<RenderOptions, "wrapper"> = {},
) {
  const { route, path, auth = null, ...renderOptions } = options;
  seedSession(auth);
  const user = userEvent.setup();
  const result = render(ui, { wrapper: buildWrapper({ route, path }), ...renderOptions });
  return {
    ...result,
    user,
    /** Current path and query, to check where a screen navigated. */
    currentLocation: () => screen.getByTestId("test-location").textContent ?? "",
  };
}

export function renderHookWithProviders<Result>(hook: () => Result, options: ProvidersOptions = {}) {
  seedSession(options.auth ?? null);
  return renderHook(hook, { wrapper: buildWrapper(options) });
}
