import { useEffect, useMemo, useState } from "react";
import type { CashierOption, NamedOption } from "../../../domain/entities/cash-payments.entity";
import { getInitialCashierId, loadCashPaymentsCatalog } from "../../di/cash-payments";
import { browserStorage, storageKeys } from "../../di/storage";
import { useAsyncResource } from "../shared/useAsyncResource";

const EMPTY_CATALOG: { cashiers: CashierOption[]; projects: NamedOption[] } = {
  cashiers: [],
  projects: [],
};

export const useCashCatalog = (initialCashierId: string) => {
  const [chosenCashierId, setSelectedCashierId] = useState(initialCashierId);
  const catalog = useAsyncResource("cash-catalog", loadCashPaymentsCatalog, EMPTY_CATALOG);
  const { cashiers, projects } = catalog.error === undefined ? catalog.data : EMPTY_CATALOG;
  const loadingCashiers = catalog.loading;

  // Until the catalog arrives the persisted choice stands; then it must be one of the cashiers.
  let selectedCashierId = chosenCashierId;
  if (catalog.error !== undefined) selectedCashierId = "";
  else if (!loadingCashiers) selectedCashierId = getInitialCashierId(chosenCashierId, cashiers);

  const projectNameById = useMemo(
    () => new Map(projects.map((project) => [project.id, project.nombre])),
    [projects],
  );

  useEffect(() => {
    if (!selectedCashierId) return;
    browserStorage.local.set(storageKeys.cashierSelectedPos, selectedCashierId);
  }, [selectedCashierId]);

  return {
    cashiers,
    loadingCashiers,
    projectNameById,
    selectedCashierId,
    setSelectedCashierId,
  };
};
