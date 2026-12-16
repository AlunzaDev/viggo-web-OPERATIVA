import { useEffect, useMemo, useState } from "react";
import { getCashPaymentFlowStorageKey } from "../../utils/cash-payments/cashPaymentsFormatters";
import {
  persistCashPaymentState,
  readPersistedCashPaymentState,
} from "../../utils/cash-payments/cashPaymentsStorage";
import { useCashActionStatus } from "./useCashActionStatus";
import { useCashCatalog } from "./useCashCatalog";
import { useCashCheckout } from "./useCashCheckout";
import { useCashShift } from "./useCashShift";

export const useCashPaymentsFlow = () => {
  const cashPaymentFlowStorageKey = useMemo(() => getCashPaymentFlowStorageKey(), []);
  // A flow left half way (same browser, within its time limit) is picked up where it was.
  const [persistedState] = useState(() => readPersistedCashPaymentState(cashPaymentFlowStorageKey));

  const status = useCashActionStatus();
  const catalog = useCashCatalog(persistedState?.selectedCashierId ?? "");
  const { selectedCashierId } = catalog;
  const shift = useCashShift({
    selectedCashierId,
    initialOpeningAmount: persistedState?.openingAmount ?? "",
    initialOpeningNotes: persistedState?.openingNotes ?? "",
    runAction: status.runAction,
    setSuccessMessage: status.setSuccessMessage,
  });
  const checkout = useCashCheckout({
    storageKey: cashPaymentFlowStorageKey,
    initialQrValue: persistedState?.qrValue ?? "",
    initialInsertAmount: persistedState?.insertAmount ?? "",
    initialTicket: persistedState?.resolvedTicket ?? null,
    initialSession: persistedState?.session ?? null,
    cashiers: catalog.cashiers,
    selectedCashierId,
    activeShiftDetail: shift.activeShiftDetail,
    loadingShift: shift.loadingShift,
    refreshActiveShift: shift.refreshActiveShift,
    status,
  });

  const { insertAmount, qrValue, resolvedTicket, session } = checkout;
  const { openingAmount, openingNotes } = shift;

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

  const setSelectedCashierId = (cashierId: string) => {
    catalog.setSelectedCashierId(cashierId);
    shift.setCutPreview(null);
    status.clearMessages();
  };

  return {
    availableCashiers: checkout.availableCashiers,
    activeShiftDetail: shift.activeShiftDetail,
    backToCashierStep: checkout.backToCashierStep,
    closeShift: shift.closeShift,
    currentStepIndex: checkout.currentStepIndex,
    cutPreview: shift.cutPreview,
    denominationLines: shift.denominationLines,
    error: status.error,
    insertAmount,
    isSessionClosed: checkout.isSessionClosed,
    isShiftRequiredForCheckout: checkout.isShiftRequiredForCheckout,
    isTicketPaid: checkout.isTicketPaid,
    loading: status.loading,
    loadingCashiers: catalog.loadingCashiers,
    loadingShift: shift.loadingShift,
    amountInputRef: checkout.amountInputRef,
    handleQrInputChange: checkout.handleQrInputChange,
    handleQrInputKeyDown: checkout.handleQrInputKeyDown,
    movementAmount: shift.movementAmount,
    movementConcept: shift.movementConcept,
    movementType: shift.movementType,
    openingAmount,
    openingNotes,
    openShift: shift.openShift,
    pendingAmount: checkout.pendingAmount,
    previewCut: shift.previewCut,
    projectedChange: checkout.projectedChange,
    projectNameById: catalog.projectNameById,
    qrInputRef: checkout.qrInputRef,
    qrValue,
    resetFlow: checkout.resetFlow,
    resolveQr: checkout.resolveQr,
    resolvedTicket,
    scannerMeta: checkout.scannerMeta,
    selectedCashier: checkout.selectedCashier,
    selectedCashierId,
    session,
    setCountNotes: shift.setCountNotes,
    setMovementAmount: shift.setMovementAmount,
    setMovementConcept: shift.setMovementConcept,
    setMovementType: shift.setMovementType,
    setOpeningAmount: shift.setOpeningAmount,
    setOpeningNotes: shift.setOpeningNotes,
    setInsertAmount: checkout.setInsertAmount,
    setSelectedCashierId,
    startSession: checkout.startSession,
    successMessage: status.successMessage,
    cancelSession: checkout.cancelSession,
    insertCash: checkout.insertCash,
    updateDenominationQuantity: shift.updateDenominationQuantity,
    registerManualMovement: shift.registerManualMovement,
    countNotes: shift.countNotes,
  };
};
