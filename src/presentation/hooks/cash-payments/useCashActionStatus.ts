import { useEffect, useState } from "react";
import { getErrorMessage } from "../../utils/cash-payments/cashPaymentsFormatters";

export type RunCashAction = (
  action: () => Promise<void>,
  fallbackError: string,
  onError?: () => void,
) => Promise<void>;

export const useCashActionStatus = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!successMessage) return;

    const timeoutId = window.setTimeout(() => {
      setSuccessMessage(null);
    }, 4500);

    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  const clearMessages = () => {
    setError(null);
    setSuccessMessage(null);
  };

  const runAction: RunCashAction = async (action, fallbackError, onError) => {
    setLoading(true);
    clearMessages();

    try {
      await action();
    } catch (requestError) {
      setError(getErrorMessage(requestError, fallbackError));
      onError?.();
    } finally {
      setLoading(false);
    }
  };

  return {
    clearMessages,
    error,
    loading,
    runAction,
    setError,
    setLoading,
    setSuccessMessage,
    successMessage,
  };
};
