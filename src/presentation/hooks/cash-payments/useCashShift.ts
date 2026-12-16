import { useEffect, useRef, useState } from "react";
import type {
  CashRegisterCutPreview,
  CashRegisterDenominationLine,
  CashRegisterShiftDetail,
} from "../../../domain/entities/cash-payments.entity";
import { createDefaultDenominationLines } from "../../utils/cash-payments/cashPaymentsFormatters";
import { getActiveCashRegisterShift } from "../../di/cash-payments";
import {
  closeCashShiftFlow,
  openCashShiftFlow,
  previewCashCutFlow,
  registerCashMovementFlow,
  resetCashCountState,
} from "../../services/cash-payments/cashPaymentsFlow";
import { createFinancialOperationKey } from "../../utils/cash-payments/cashPaymentsIdempotency";
import type { RunCashAction } from "./useCashActionStatus";

type UseCashShiftOptions = {
  selectedCashierId: string;
  initialOpeningAmount: string;
  initialOpeningNotes: string;
  runAction: RunCashAction;
  setSuccessMessage: (message: string | null) => void;
};

export const useCashShift = ({
  selectedCashierId,
  initialOpeningAmount,
  initialOpeningNotes,
  runAction,
  setSuccessMessage,
}: UseCashShiftOptions) => {
  const pendingMovementRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const [openingAmount, setOpeningAmount] = useState(initialOpeningAmount);
  const [openingNotes, setOpeningNotes] = useState(initialOpeningNotes);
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
  const [refreshingShift, setLoadingShift] = useState(false);
  // The cashier whose shift was last looked up; until it matches the selected one, the shift is loading.
  const [shiftLoadedFor, setShiftLoadedFor] = useState<string | null>(null);
  const loadingShift =
    refreshingShift || (Boolean(selectedCashierId.trim()) && shiftLoadedFor !== selectedCashierId);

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

  const openShift = () =>
    runAction(async () => {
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
    }, "No se pudo abrir la caja.");

  const registerManualMovement = () =>
    runAction(async () => {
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
    }, "No se pudo registrar el movimiento.");

  const updateDenominationQuantity = (index: number, value: string) => {
    setDenominationLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, quantity: value } : line,
      ),
    );
  };

  const previewCut = () =>
    runAction(async () => {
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
    }, "No se pudo calcular el corte.");

  const closeShift = () =>
    runAction(async () => {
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
    }, "No se pudo cerrar el turno.");

  return {
    activeShiftDetail,
    closeShift,
    countNotes,
    cutPreview,
    denominationLines,
    loadingShift,
    movementAmount,
    movementConcept,
    movementType,
    openingAmount,
    openingNotes,
    openShift,
    previewCut,
    refreshActiveShift,
    registerManualMovement,
    setCountNotes,
    setCutPreview,
    setMovementAmount,
    setMovementConcept,
    setMovementType,
    setOpeningAmount,
    setOpeningNotes,
    updateDenominationQuantity,
  };
};
