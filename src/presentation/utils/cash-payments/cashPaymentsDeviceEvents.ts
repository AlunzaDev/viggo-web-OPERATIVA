import type {
  CashSession,
  CashierOption,
} from "../../../domain/entities/cash-payments.entity";

export const createManualCashDeviceEvent = (
  session: CashSession,
  selectedCashier: CashierOption | null,
  idempotencyKey: string,
) => ({
  idempotencyKey,
  source: "viggo_web",
  moduloId: session.moduloId,
  moduloIdentificador: session.moduloIdentificador ?? selectedCashier?.identificador,
  deviceMode: "manual",
  hardwareDeviceId: null,
  inputMode: "manual",
});
