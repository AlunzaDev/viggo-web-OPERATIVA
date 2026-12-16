import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type {
  CashRegisterShiftDetail,
  CashSession,
  CashierOption,
  TicketView,
} from "../../../domain/entities/cash-payments.entity";
import {
  CLOSED_SESSION_STATUSES,
  getErrorMessage,
} from "../../utils/cash-payments/cashPaymentsFormatters";
import {
  cancelCashSessionFlow,
  insertCashFlow,
  resolveQrFlow,
  startCashSessionFlow,
} from "../../services/cash-payments/cashPaymentsFlow";
import {
  createEmptyScannerMeta,
  isTicketIdReady,
  SCANNER_IDLE_RESOLVE_MS,
} from "../../utils/cash-payments/cashPaymentsScanner";
import { clearPersistedCashPaymentState } from "../../utils/cash-payments/cashPaymentsStorage";
import { createFinancialOperationKey } from "../../utils/cash-payments/cashPaymentsIdempotency";
import type { useCashActionStatus } from "./useCashActionStatus";

const ENABLE_QR_AUTO_FOCUS = true;

type UseCashCheckoutOptions = {
  storageKey: string;
  initialQrValue: string;
  initialInsertAmount: string;
  initialTicket: TicketView | null;
  initialSession: CashSession | null;
  cashiers: CashierOption[];
  selectedCashierId: string;
  activeShiftDetail: CashRegisterShiftDetail | null;
  loadingShift: boolean;
  refreshActiveShift: (cashierId: string) => Promise<void>;
  status: ReturnType<typeof useCashActionStatus>;
};

export const useCashCheckout = ({
  storageKey,
  initialQrValue,
  initialInsertAmount,
  initialTicket,
  initialSession,
  cashiers,
  selectedCashierId,
  activeShiftDetail,
  loadingShift,
  refreshActiveShift,
  status,
}: UseCashCheckoutOptions) => {
  const { clearMessages, loading, runAction, setError, setLoading, setSuccessMessage } = status;
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const scannerResolveTimeoutRef = useRef<number | null>(null);
  const lastAutoResolvedQrRef = useRef("");
  const pendingInsertRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const [qrValue, setQrValue] = useState(initialQrValue);
  const [insertAmount, setInsertAmount] = useState(initialInsertAmount);
  const [resolvedTicket, setResolvedTicket] = useState<TicketView | null>(initialTicket);
  const [session, setSession] = useState<CashSession | null>(initialSession);
  const [scannerMeta, setScannerMeta] = useState(createEmptyScannerMeta);

  const availableCashiers = useMemo(() => {
    if (!resolvedTicket?.proyecto) return cashiers;
    const scopedCashiers = cashiers.filter(
      (cashier) => cashier.proyecto === resolvedTicket.proyecto,
    );
    return scopedCashiers.length > 0 ? scopedCashiers : cashiers;
  }, [cashiers, resolvedTicket]);

  const selectedCashier = useMemo(
    () =>
      availableCashiers.find((cashier) => cashier.id === selectedCashierId) ??
      cashiers.find((cashier) => cashier.id === selectedCashierId) ??
      null,
    [availableCashiers, cashiers, selectedCashierId],
  );

  const pendingAmount = useMemo(() => {
    if (!session) return resolvedTicket ? resolvedTicket.monto : 0;
    return Math.max(session.amountExpected - session.amountReceived, 0);
  }, [resolvedTicket, session]);

  const projectedChange = useMemo(() => {
    const amount = Number(insertAmount);
    if (!session || !Number.isFinite(amount) || amount <= 0) {
      return session?.changeAmount ?? 0;
    }

    return Math.max(amount - pendingAmount, 0);
  }, [insertAmount, pendingAmount, session]);

  const isTicketPaid = useMemo(
    () => Boolean(resolvedTicket?.pagado) || session?.status === "paid",
    [resolvedTicket, session],
  );

  const isSessionClosed = useMemo(
    () => Boolean(session && CLOSED_SESSION_STATUSES.includes(session.status)),
    [session],
  );

  const currentStepIndex = useMemo(() => {
    if (isTicketPaid) return 2;
    if (session) return 1;
    return 0;
  }, [isTicketPaid, session]);

  const isShiftRequiredForCheckout = useMemo(
    () =>
      currentStepIndex === 0 &&
      Boolean(selectedCashierId) &&
      !loadingShift &&
      !activeShiftDetail,
    [activeShiftDetail, currentStepIndex, loadingShift, selectedCashierId],
  );

  const focusQrInput = () => {
    if (!ENABLE_QR_AUTO_FOCUS) return;

    window.setTimeout(() => {
      qrInputRef.current?.focus();
      qrInputRef.current?.select();
    }, 0);
  };

  const focusAmountInput = () => {
    window.setTimeout(() => {
      amountInputRef.current?.focus();
      amountInputRef.current?.select();
    }, 0);
  };

  const clearScannerTimeout = () => {
    if (scannerResolveTimeoutRef.current !== null) {
      window.clearTimeout(scannerResolveTimeoutRef.current);
      scannerResolveTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    if (!ENABLE_QR_AUTO_FOCUS) {
      return;
    }

    if (isShiftRequiredForCheckout) {
      return;
    }

    if (currentStepIndex === 1 && session && !isSessionClosed) {
      focusAmountInput();
      return;
    }

    if (currentStepIndex === 0) {
      focusQrInput();
    }
  }, [currentStepIndex, isSessionClosed, isShiftRequiredForCheckout, session]);

  useEffect(() => {
    if (!isShiftRequiredForCheckout) {
      return;
    }

    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement) {
      activeElement.blur();
    }
  }, [isShiftRequiredForCheckout]);

  const resolveQr = async (source: "scanner" | "manual" = "manual") => {
    if (!qrValue.trim()) {
      setError("Captura o escanea un QR de boleto.");
      setSuccessMessage(null);
      focusQrInput();
      return;
    }

    setLoading(true);
    clearMessages();
    clearScannerTimeout();

    try {
      const result = await resolveQrFlow({
        qrValue,
        selectedCashierId,
        activeShiftDetail,
      });

      setResolvedTicket(result.ticket);
      setSession(result.session);
      setSuccessMessage(result.successMessage);
      setScannerMeta({
        isScannerLikely: false,
        lastCompletedInput: source,
      });
    } catch (requestError) {
      setResolvedTicket(null);
      setSession(null);
      setScannerMeta({
        isScannerLikely: false,
        lastCompletedInput: source,
      });
      setError(getErrorMessage(requestError, "No se pudo validar el boleto."));
      focusQrInput();
    } finally {
      setLoading(false);
    }
  };

  const resolveQrFromScanner = useEffectEvent(() => resolveQr("manual"));

  useEffect(() => {
    if (
      !isTicketIdReady(qrValue) ||
      loading ||
      currentStepIndex !== 0 ||
      !qrValue.trim() ||
      lastAutoResolvedQrRef.current === qrValue.trim()
    ) {
      clearScannerTimeout();
      return;
    }

    clearScannerTimeout();
    scannerResolveTimeoutRef.current = window.setTimeout(() => {
      lastAutoResolvedQrRef.current = qrValue.trim();
      void resolveQrFromScanner();
    }, SCANNER_IDLE_RESOLVE_MS);

    return clearScannerTimeout;
  }, [currentStepIndex, loading, qrValue]);

  const startSession = () =>
    runAction(async () => {
      const nextSession = await startCashSessionFlow({
        ticket: resolvedTicket,
        selectedCashierId,
        activeShiftDetail,
      });
      setSession(nextSession);
      setSuccessMessage("Cobro iniciado.");
    }, "No se pudo iniciar el cobro.");

  const insertCash = () =>
    runAction(
      async () => {
        const fingerprint = `${session?.id ?? ""}:${insertAmount}`;
        if (pendingInsertRef.current?.fingerprint !== fingerprint) {
          pendingInsertRef.current = {
            fingerprint,
            key: createFinancialOperationKey("cash-insertion"),
          };
        }
        const nextSession = await insertCashFlow({
          session,
          insertAmount,
          selectedCashier,
          idempotencyKey: pendingInsertRef.current.key,
        });
        pendingInsertRef.current = null;
        setSession(nextSession);
        await refreshActiveShift(nextSession.moduloId || selectedCashierId);

        if (nextSession.status === "paid") {
          setResolvedTicket((current) =>
            current
              ? {
                  ...current,
                  pagado: true,
                  horaCobro:
                    nextSession.completedAt && Number.isFinite(nextSession.completedAt)
                      ? nextSession.completedAt
                      : Date.now(),
                }
              : current,
          );
        }

        setSuccessMessage(
          nextSession.status === "paid"
            ? "Cobro completado y ticket marcado como pagado."
            : "Efectivo registrado en el cobro.",
        );

        if (nextSession.status !== "paid") {
          setInsertAmount("");
          focusAmountInput();
        }
      },
      "No se pudo registrar el efectivo.",
      focusAmountInput,
    );

  const cancelSession = () =>
    runAction(async () => {
      let cancellationReason: string | undefined;
      if (session && session.amountReceived > 0) {
        cancellationReason =
          window.prompt(
            "Este cobro ya tiene efectivo registrado. Captura el motivo de cancelacion:",
          )?.trim() || undefined;
      }

      const nextSession = await cancelCashSessionFlow({
        session,
        cancellationReason,
      });
      setSession(nextSession);
      setSuccessMessage("Cobro cancelado.");
    }, "No se pudo cancelar el cobro.");

  const resetFlow = () => {
    setResolvedTicket(null);
    setSession(null);
    setQrValue("");
    setInsertAmount("");
    setScannerMeta({
      isScannerLikely: false,
      lastCompletedInput: null,
    });
    clearMessages();
    clearPersistedCashPaymentState(storageKey);
    focusQrInput();
  };

  const backToCashierStep = () => {
    setSession(null);
    clearMessages();
  };

  const handleQrInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      clearScannerTimeout();
      setScannerMeta({
        isScannerLikely: false,
        lastCompletedInput: "manual",
      });
      void resolveQr("manual");
    }
  };

  const handleQrInputChange = (value: string) => {
    setQrValue(value);

    const isReady = isTicketIdReady(value);

    setScannerMeta((current) => ({
      ...current,
      isScannerLikely: isReady,
    }));

    if (!value.trim()) {
      clearScannerTimeout();
    }
  };

  return {
    amountInputRef,
    availableCashiers,
    backToCashierStep,
    cancelSession,
    currentStepIndex,
    handleQrInputChange,
    handleQrInputKeyDown,
    insertAmount,
    insertCash,
    isSessionClosed,
    isShiftRequiredForCheckout,
    isTicketPaid,
    pendingAmount,
    projectedChange,
    qrInputRef,
    qrValue,
    resetFlow,
    resolveQr,
    resolvedTicket,
    scannerMeta,
    selectedCashier,
    session,
    setInsertAmount,
    startSession,
  };
};
