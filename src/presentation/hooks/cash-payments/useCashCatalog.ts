import { useEffect, useMemo, useState } from "react";
import type { CashierOption, NamedOption } from "../../../domain/entities/cash-payments.entity";
import { getInitialCashierId, loadCashPaymentsCatalog } from "../../di/cash-payments";
import { browserStorage, storageKeys } from "../../di/storage";

export const useCashCatalog = (initialCashierId: string) => {
  const [cashiers, setCashiers] = useState<CashierOption[]>([]);
  const [projects, setProjects] = useState<NamedOption[]>([]);
  const [selectedCashierId, setSelectedCashierId] = useState(initialCashierId);
  const [loadingCashiers, setLoadingCashiers] = useState(true);

  const projectNameById = useMemo(
    () => new Map(projects.map((project) => [project.id, project.nombre])),
    [projects],
  );

  useEffect(() => {
    if (!selectedCashierId) return;
    browserStorage.local.set(storageKeys.cashierSelectedPos, selectedCashierId);
  }, [selectedCashierId]);

  useEffect(() => {
    void (async () => {
      setLoadingCashiers(true);
      try {
        const { cashiers: nextCashiers, projects: nextProjects } =
          await loadCashPaymentsCatalog();

        setCashiers(nextCashiers);
        setProjects(nextProjects);
        setSelectedCashierId((current) =>
          getInitialCashierId(current, nextCashiers),
        );
      } catch {
        setCashiers([]);
        setProjects([]);
        setSelectedCashierId("");
      } finally {
        setLoadingCashiers(false);
      }
    })();
  }, []);

  return {
    cashiers,
    loadingCashiers,
    projectNameById,
    selectedCashierId,
    setSelectedCashierId,
  };
};
