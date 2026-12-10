import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type {
  CashRegisterCutPreview,
  CashRegisterDenominationLine,
  CashRegisterShiftDetail,
  CashSession,
  CashierOption,
  NamedOption,
  TicketView,
} from "../../../domain/entities/cash-payments.entity";
import {
  CLOSED_SESSION_STATUSES,
  createDefaultDenominationLines,
  getCashPaymentFlowStorageKey,
  getErrorMessage,
} from "../../utils/cash-payments/cashPaymentsFormatters";
import {
  getActiveCashRegisterShift,
} from "../../di/cash-payments";
import {
  getInitialCashierId,
  loadCashPaymentsCatalog,
} from "../../di/cash-payments";
import {
  cancelCashSessionFlow,
  closeCashShiftFlow,
  insertCashFlow,
  openCashShiftFlow,
  previewCashCutFlow,
  registerCashMovementFlow,
  resetCashCountState,
  resolveQrFlow,
  startCashSessionFlow,
} from "../../services/cash-payments/cashPaymentsFlow";
import {
  createEmptyScannerMeta,
  isTicketIdReady,
  SCANNER_IDLE_RESOLVE_MS,
} from "../../utils/cash-payments/cashPaymentsScanner";
import {
  clearPersistedCashPaymentState,
  persistCashPaymentState,
  readPersistedCashPaymentState,
} from "../../utils/cash-payments/cashPaymentsStorage";
import { createFinancialOperationKey } from "../../utils/cash-payments/cashPaymentsIdempotency";
import { browserStorage, storageKeys } from "../../di/storage";

const ENABLE_QR_AUTO_FOCUS = true;

export const useCashPaymentsFlow = () => {
  const cashPaymentFlowStorageKey = useMemo(() => getCashPaymentFlowStorageKey(), []);
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const scannerResolveTimeoutRef = useRef<number | null>(null);
  const lastAutoResolvedQrRef = useRef("");
  const pendingInsertRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const pendingMovementRef = useRef<{ fingerprint: string; key: string } | null>(null);

  // A flow left half way (same browser, within its time limit) is picked up where it was.
  const [persistedState] = useState(() => readPersistedCashPaymentState(cashPaymentFlowStorageKey));
  const [qrValue, setQrValue] = useState(persistedState?.qrValue ?? "");
  const [cashiers, setCashiers] = useState<CashierOption[]>([]);
  const [projects, setProjects] = useState<NamedOption[]>([]);
  const [selectedCashierId, setSelectedCashierIdState] = useState(persistedState?.selectedCashierId ?? "");
  const [insertAmount, setInsertAmount] = useState(persistedState?.insertAmount ?? "");
  const [openingAmount, setOpeningAmount] = useState(persistedState?.openingAmount ?? "");
  const [openingNotes, setOpeningNotes] = useState(persistedState?.openingNotes ?? "");
  const [resolvedTicket, setResolvedTicket] = useState<TicketView | null>(persistedState?.resolvedTicket ?? null);
  const [session, setSession] = useState<CashSession | null>(persistedState?.session ?? null);
  const [shiftDetailState, setActiveShiftDetail] =
    useState<CashRegisterShiftDetail | null>(null);
  const activeShiftDetail = selectedCashierId.trim() ? shiftDetailState : null;
  const [cutPreview, setCutPreview] = useState<CashRegisterCutPreview | null>(null);
  const [movementAmount, setMovementAmount] = useState("");
  const [movementConcept, setMovementConcept] = useState("");
  const [movementType, setMovementType] = useState<"manual_income" | "manual_expense">(
    "manual_income",
  );
  const [countNotes, setCountNotes] = useState("");
  const [denominationLines, setDenominationLines] = useState<CashRegisterDenominationLine[]>(
    () => createDefaultDenominationLines(),
  );
  const [loading, setLoading] = useState(false);
  const [loadingCashiers, setLoadingCashiers] = useState(true);
  const [refreshingShift, setLoadingShift] = useState(false);
  // The cashier whose shift was last looked up; until it matches the selected one, the shift is loading.
  const [shiftLoadedFor, setShiftLoadedFor] = useState<string | null>(null);
  const loadingShift =
    refreshingShift || (Boolean(selectedCashierId.trim()) && shiftLoadedFor !== selectedCashierId);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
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

  const projectNameById = useMemo(
    () => new Map(projects.map((project) => [project.id, project.nombre])),
    [projects],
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

  const clearMessages = () => {
    setError(null);
    setSuccessMessage(null);
  };

  const setSelectedCashierId = (cashierId: string) => {
    setSelectedCashierIdState(cashierId);
    setCutPreview(null);
    clearMessages();
  };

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
    if (!successMessage) return;

    const timeoutId = window.setTimeout(() => {
      setSuccessMessage(null);
    }, 4500);

    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  useEffect(() => {
    if (!selectedCashierId) return;
    browserStorage.local.set(storageKeys.cashierSelectedPos, selectedCashierId);
  }, [selectedCashierId]);

  useEffect(() => {
    persistCashPaymentState({
      storageKey: cashPaymentFlowStorageKey,
      qrValue,
      selectedCashierId,
      insertAmount,
      openingAmount,
      openingNotes,
      resolvedTicket,
      session,
    });
  }, [
    cashPaymentFlowStorageKey,
    insertAmount,
    openingAmount,
    openingNotes,
    qrValue,
    resolvedTicket,
    selectedCashierId,
    session,
  ]);

  useEffect(() => {
    void (async () => {
      setLoadingCashiers(true);
      try {
        const { cashiers: nextCashiers, projects: nextProjects } =
          await loadCashPaymentsCatalog();

        setCashiers(nextCashiers);
        setProjects(nextProjects);
        setSelectedCashierIdState((current) =>
          getInitialCashierId(current, nextCashiers),
        );
      } catch {
        setCashiers([]);
        setProjects([]);
        setSelectedCashierIdState("");
      } finally {
        setLoadingCashiers(false);
      }
    })();
  }, []);

  const refreshActiveShift = async (cashierId: string) => {
    if (!cashierId.trim()) {
      setActiveShiftDetail(null);
      return;
    }

    setLoadingShift(true);
    try {
      setActiveShiftDetail(await getActiveCashRegisterShift(cashierId));
      setCutPreview(null);
    } catch {
      setActiveShiftDetail(null);
      setCutPreview(null);
    } finally {
      setLoadingShift(false);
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
    const cashierId = selectedCashierId;
    if (!cashierId.trim()) return;
    let active = true;
    getActiveCashRegisterShift(cashierId).then(
      (detail) => {
        if (!active) return;
        setActiveShiftDetail(detail);
        setCutPreview(null);
        setShiftLoadedFor(cashierId);
      },
      () => {
        if (!active) return;
        setActiveShiftDetail(null);
        setCutPreview(null);
        setShiftLoadedFor(cashierId);
      },
    );
    return () => {
      active = false;
    };
  }, [selectedCashierId]);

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

  const startSession = async () => {
    setLoading(true);
    clearMessages();

    try {
      const nextSession = await startCashSessionFlow({
        ticket: resolvedTicket,
        selectedCashierId,
        activeShiftDetail,
      });
      setSession(nextSession);
      setSuccessMessage("Cobro iniciado.");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo iniciar el cobro."));
    } finally {
      setLoading(false);
    }
  };

  const insertCash = async () => {
    setLoading(true);
    clearMessages();

    try {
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
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo registrar el efectivo."));
      focusAmountInput();
    } finally {
      setLoading(false);
    }
  };

  const cancelSession = async () => {
    setLoading(true);
    clearMessages();

    try {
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
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo cancelar el cobro."));
    } finally {
      setLoading(false);
    }
  };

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
    clearPersistedCashPaymentState(cashPaymentFlowStorageKey);
    focusQrInput();
  };

  const backToCashierStep = () => {
    setSession(null);
    clearMessages();
  };

  const openShift = async () => {
    setLoading(true);
    clearMessages();

    try {
      const shiftDetail = await openCashShiftFlow({
        selectedCashierId,
        openingAmount,
        openingNotes,
      });

      setActiveShiftDetail(shiftDetail);
      setOpeningAmount("");
      setOpeningNotes("");
      setCutPreview(null);
      setSuccessMessage("Caja abierta correctamente. Ya puedes cobrar boletos.");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo abrir la caja."));
    } finally {
      setLoading(false);
    }
  };

  const registerManualMovement = async () => {
    setLoading(true);
    clearMessages();

    try {
      const fingerprint = `${activeShiftDetail?.shift.id ?? ""}:${movementType}:${movementConcept.trim()}:${movementAmount}`;
      if (pendingMovementRef.current?.fingerprint !== fingerprint) {
        pendingMovementRef.current = {
          fingerprint,
          key: createFinancialOperationKey("cash-movement"),
        };
      }
      const detail = await registerCashMovementFlow({
        activeShiftDetail,
        movementType,
        movementConcept,
        movementAmount,
        idempotencyKey: pendingMovementRef.current.key,
      });
      pendingMovementRef.current = null;
      if (detail) {
        setActiveShiftDetail(detail);
      } else if (activeShiftDetail) {
        await refreshActiveShift(activeShiftDetail.shift.moduloId);
      }

      setMovementAmount("");
      setMovementConcept("");
      setCutPreview(null);
      setSuccessMessage("Movimiento registrado en la caja.");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo registrar el movimiento."));
    } finally {
      setLoading(false);
    }
  };

  const updateDenominationQuantity = (index: number, value: string) => {
    setDenominationLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, quantity: value } : line,
      ),
    );
  };

  const previewCut = async () => {
    setLoading(true);
    clearMessages();

    try {
      const nextCutPreview = await previewCashCutFlow({
        activeShiftDetail,
        denominationLines,
        countNotes,
      });
      if (activeShiftDetail) {
        await refreshActiveShift(activeShiftDetail.shift.moduloId);
      }
      setCutPreview(nextCutPreview);
      setSuccessMessage("Conteo guardado y corte calculado.");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo calcular el corte."));
    } finally {
      setLoading(false);
    }
  };

  const closeShift = async () => {
    setLoading(true);
    clearMessages();

    try {
      await closeCashShiftFlow({
        activeShiftDetail,
        denominationLines,
        countNotes,
      });

      setSuccessMessage("Turno cerrado correctamente.");
      if (activeShiftDetail) {
        await refreshActiveShift(activeShiftDetail.shift.moduloId);
      }
      const resetState = resetCashCountState();
      setCutPreview(resetState.cutPreview);
      setDenominationLines(resetState.denominationLines);
      setCountNotes(resetState.countNotes);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "No se pudo cerrar el turno."));
    } finally {
      setLoading(false);
    }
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
    availableCashiers,
    activeShiftDetail,
    backToCashierStep,
    closeShift,
    currentStepIndex,
    cutPreview,
    denominationLines,
    error,
    insertAmount,
    isSessionClosed,
    isShiftRequiredForCheckout,
    isTicketPaid,
    loading,
    loadingCashiers,
    loadingShift,
    amountInputRef,
    handleQrInputChange,
    handleQrInputKeyDown,
    movementAmount,
    movementConcept,
    movementType,
    openingAmount,
    openingNotes,
    openShift,
    pendingAmount,
    previewCut,
    projectedChange,
    projectNameById,
    qrInputRef,
    qrValue,
    resetFlow,
    resolveQr,
    resolvedTicket,
    scannerMeta,
    selectedCashier,
    selectedCashierId,
    session,
    setCountNotes,
    setMovementAmount,
    setMovementConcept,
    setMovementType,
    setOpeningAmount,
    setOpeningNotes,
    setInsertAmount,
    setSelectedCashierId,
    startSession,
    successMessage,
    cancelSession,
    insertCash,
    updateDenominationQuantity,
    registerManualMovement,
    countNotes,
  };
};
