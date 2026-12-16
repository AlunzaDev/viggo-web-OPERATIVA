import { vi } from "vitest";

// Screens never reach the network: every call goes to this double of the axios instance.
// A call nobody answered stays pending, so a screen shows its loading state.
type ApiCall = (...args: unknown[]) => Promise<unknown>;
const pending: ApiCall = () => new Promise(() => undefined);

export const apiMock = {
  get: vi.fn<ApiCall>(pending),
  post: vi.fn<ApiCall>(pending),
  put: vi.fn<ApiCall>(pending),
  patch: vi.fn<ApiCall>(pending),
  delete: vi.fn<ApiCall>(pending),
};

export const resetApiMock = () => {
  for (const method of Object.values(apiMock)) {
    method.mockReset();
    method.mockImplementation(pending);
  }
};
