import { Component, type ReactNode } from "react";
import { FiAlertTriangle, FiRefreshCw, FiServer } from "react-icons/fi";
import { checkBackendAvailability } from "../../di/http";
import { browserStorage, storageKeys } from "../../di/storage";
import "./AppErrorBoundary.css";

const BACKEND_OUTAGE_MAX_RELOAD_ATTEMPTS = 5;
const BACKEND_OUTAGE_AUTO_RELOAD_DELAY_MS = 1_500;
const BACKEND_OUTAGE_STABLE_RESET_MS = 30_000;
const BACKEND_OUTAGE_FIRST_COOLDOWN_MS = 5 * 60 * 1_000;
const BACKEND_OUTAGE_NEXT_COOLDOWN_MS = 10 * 60 * 1_000;

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
  isRetrying: boolean;
  retryMessage: string;
  message: string;
  autoReloadAttempts: number;
  cooldownRemainingMs: number;
};

const isBackendOutageMessage = (message: string) => {
  const normalizedMessage = message.toLowerCase();
  return (
    normalizedMessage.includes("backend") ||
    normalizedMessage.includes("network") ||
    normalizedMessage.includes("servidor") ||
    normalizedMessage.includes("respuesta") ||
    normalizedMessage.includes("reconectar") ||
    normalizedMessage.includes("conexion")
  );
};

const readBackendOutageReloadAttempts = () => {
  return readPositiveSessionNumber(storageKeys.backendOutageReloadAttempts);
};

const readPositiveSessionNumber = (key: string) => {
  const rawValue = browserStorage.session.get(key);
  const attempts = Number(rawValue);
  return Number.isFinite(attempts) && attempts > 0 ? attempts : 0;
};

const writeBackendOutageReloadAttempts = (attempts: number) => {
  browserStorage.session.set(storageKeys.backendOutageReloadAttempts, String(attempts));
};

const clearBackendOutageReloadAttempts = () => {
  browserStorage.session.remove(storageKeys.backendOutageReloadAttempts);
  browserStorage.session.remove(storageKeys.backendOutageCooldownUntil);
  browserStorage.session.remove(storageKeys.backendOutageFailedBatches);
};

const readBackendOutageCooldownUntil = () => {
  return readPositiveSessionNumber(storageKeys.backendOutageCooldownUntil);
};

const writeBackendOutageCooldownUntil = (cooldownUntil: number) => {
  browserStorage.session.set(storageKeys.backendOutageCooldownUntil, String(cooldownUntil));
};

const readBackendOutageFailedBatches = () => {
  return readPositiveSessionNumber(storageKeys.backendOutageFailedBatches);
};

const writeBackendOutageFailedBatches = (failedBatches: number) => {
  browserStorage.session.set(storageKeys.backendOutageFailedBatches, String(failedBatches));
};

const clearBackendOutageCooldown = () => {
  browserStorage.session.remove(storageKeys.backendOutageCooldownUntil);
};

const formatCountdown = (remainingMs: number) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  private autoReloadTimeoutId: number | undefined;
  private stableResetTimeoutId: number | undefined;
  private cooldownIntervalId: number | undefined;

  public constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      isRetrying: false,
      retryMessage: "",
      message: "",
      autoReloadAttempts: readBackendOutageReloadAttempts(),
      cooldownRemainingMs: Math.max(0, readBackendOutageCooldownUntil() - Date.now()),
    };
  }

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    const message =
      error?.message?.trim() ||
      "Recarga la página o intenta de nuevo en unos momentos.";

    return {
      hasError: true,
      isRetrying: false,
      retryMessage: "",
      message,
      autoReloadAttempts: readBackendOutageReloadAttempts(),
      cooldownRemainingMs: Math.max(0, readBackendOutageCooldownUntil() - Date.now()),
    };
  }

  public componentDidMount() {
    this.scheduleStableReset();
  }

  public componentDidCatch(error: Error) {
    this.scheduleAutoReloadForBackendOutage(error);
  }

  public componentWillUnmount() {
    if (this.autoReloadTimeoutId !== undefined) {
      window.clearTimeout(this.autoReloadTimeoutId);
    }

    if (this.stableResetTimeoutId !== undefined) {
      window.clearTimeout(this.stableResetTimeoutId);
    }

    if (this.cooldownIntervalId !== undefined) {
      window.clearInterval(this.cooldownIntervalId);
    }
  }

  private readonly scheduleStableReset = () => {
    if (this.stableResetTimeoutId !== undefined) {
      window.clearTimeout(this.stableResetTimeoutId);
    }

    this.stableResetTimeoutId = window.setTimeout(() => {
      if (!this.state.hasError) {
        clearBackendOutageReloadAttempts();
        this.setState({ autoReloadAttempts: 0 });
      }
    }, BACKEND_OUTAGE_STABLE_RESET_MS);
  };

  private readonly scheduleAutoReloadForBackendOutage = (error: Error) => {
    const message =
      error?.message?.trim() ||
      this.state.message ||
      "Recarga la página o intenta de nuevo en unos momentos.";

    if (!isBackendOutageMessage(message)) return;

    const cooldownUntil = readBackendOutageCooldownUntil();
    if (cooldownUntil > Date.now()) {
      this.startCooldownCountdown(cooldownUntil);
      return;
    }

    if (cooldownUntil > 0) {
      clearBackendOutageCooldown();
      writeBackendOutageReloadAttempts(0);
    }

    const currentAttempts = readBackendOutageReloadAttempts();
    if (currentAttempts >= BACKEND_OUTAGE_MAX_RELOAD_ATTEMPTS) {
      this.startCooldownAfterFailedBatch(currentAttempts);
      return;
    }

    const nextAttempts = currentAttempts + 1;
    writeBackendOutageReloadAttempts(nextAttempts);
    this.setState({
      autoReloadAttempts: nextAttempts,
      retryMessage: `Conexion perdida. Recargando automaticamente (${nextAttempts}/${BACKEND_OUTAGE_MAX_RELOAD_ATTEMPTS})...`,
    });

    this.autoReloadTimeoutId = window.setTimeout(() => {
      window.location.reload();
    }, BACKEND_OUTAGE_AUTO_RELOAD_DELAY_MS);
  };

  private readonly startCooldownAfterFailedBatch = (currentAttempts: number) => {
    const nextFailedBatches = readBackendOutageFailedBatches() + 1;
    writeBackendOutageFailedBatches(nextFailedBatches);

    const cooldownMs =
      nextFailedBatches === 1
        ? BACKEND_OUTAGE_FIRST_COOLDOWN_MS
        : BACKEND_OUTAGE_NEXT_COOLDOWN_MS;
    const cooldownUntil = Date.now() + cooldownMs;
    writeBackendOutageCooldownUntil(cooldownUntil);

    this.setState({ autoReloadAttempts: currentAttempts });
    this.startCooldownCountdown(cooldownUntil);
  };

  private readonly startCooldownCountdown = (cooldownUntil: number) => {
    if (this.cooldownIntervalId !== undefined) {
      window.clearInterval(this.cooldownIntervalId);
    }

    const updateCooldown = () => {
      const remainingMs = Math.max(0, cooldownUntil - Date.now());

      if (remainingMs <= 0) {
        window.clearInterval(this.cooldownIntervalId);
        this.cooldownIntervalId = undefined;
        clearBackendOutageCooldown();
        writeBackendOutageReloadAttempts(0);
        this.setState({
          autoReloadAttempts: 0,
          cooldownRemainingMs: 0,
          retryMessage: "Reiniciando ciclo de reconexion automaticamente...",
        });
        this.autoReloadTimeoutId = window.setTimeout(() => {
          window.location.reload();
        }, BACKEND_OUTAGE_AUTO_RELOAD_DELAY_MS);
        return;
      }

      this.setState({
        cooldownRemainingMs: remainingMs,
        retryMessage: `Siguiente ciclo automatico en ${formatCountdown(remainingMs)}.`,
      });
    };

    updateCooldown();
    this.cooldownIntervalId = window.setInterval(updateCooldown, 1_000);
  };

  private readonly handleRetry = async () => {
    if (this.state.isRetrying) return;

    this.setState({
      isRetrying: true,
      retryMessage: "Revisando la conexión...",
    });

    const isBackendAvailable = await checkBackendAvailability();

    if (isBackendAvailable) {
      clearBackendOutageReloadAttempts();
      window.location.reload();
      return;
    }

    this.setState({
      isRetrying: false,
      retryMessage: "El sistema sigue sin responder. Intenta de nuevo en unos momentos.",
    });
  };

  public render() {
    if (this.state.hasError) {
      const isBackendOutage = isBackendOutageMessage(this.state.message);
      const isWaitingForNextCycle = isBackendOutage && this.state.cooldownRemainingMs > 0;
      const shouldHideBackendOutageDuringAutoReload =
        isBackendOutage &&
        !isWaitingForNextCycle &&
        this.state.autoReloadAttempts > 0 &&
        this.state.autoReloadAttempts <= BACKEND_OUTAGE_MAX_RELOAD_ATTEMPTS;

      if (shouldHideBackendOutageDuringAutoReload) {
        return null;
      }

      const title = isBackendOutage ? "Sin conexión con el sistema" : "Ocurrió un error inesperado";
      const description = isBackendOutage
        ? isWaitingForNextCycle
          ? "No se pudo recuperar la conexión. Esperaremos unos minutos y volveremos a intentar solos."
          : this.state.autoReloadAttempts >= BACKEND_OUTAGE_MAX_RELOAD_ATTEMPTS
          ? "No se pudo recuperar la conexión después de varios intentos. En unos minutos volveremos a intentar."
          : "El sistema de este estacionamiento no responde. Vamos a recargar la página para intentar reconectar."
        : "Recarga la página o intenta de nuevo en unos momentos.";
      const Icon = isBackendOutage ? FiServer : FiAlertTriangle;

      return (
        <div className={`app-error-boundary${isBackendOutage ? " is-outage" : ""}`}>
          <div aria-hidden="true" className="app-error-boundary__background" />
          <div aria-hidden="true" className="app-error-boundary__tint" />
          <div aria-hidden="true" className="app-error-boundary__glow" />
          <div className="app-error-boundary__card">
            <div className="app-error-boundary__icon">
              <Icon size={36} strokeWidth={2.2} />
            </div>
            <p className="app-error-boundary__eyebrow">
              {isBackendOutage ? "Operacion detenida" : "Error de aplicacion"}
            </p>
            <h1 className="app-error-boundary__title">{title}</h1>
            <p className="app-error-boundary__description">{description}</p>
            <p className="app-error-boundary__message">{this.state.message}</p>
            <button
              type="button"
              className="app-error-boundary__retry"
              onClick={() => void this.handleRetry()}
              disabled={this.state.isRetrying}
            >
              <FiRefreshCw size={17} />
              {this.state.isRetrying ? "Verificando..." : "Reintentar conexion"}
            </button>
            {this.state.retryMessage ? (
              <p role="status" className="app-error-boundary__retry-message">
                {this.state.retryMessage}
              </p>
            ) : null}
            <p className="app-error-boundary__hint">
              Si persiste, revisa el backend o contacta al equipo de soporte.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
