import { useCallback, useEffect, useState } from "react";
import { ParkingEntity } from "../../../domain/entities/parking.entity";
import { getParkingsUseCase } from "../../di/parkings";

export function useParkings() {
    const [parkings, setParkings] = useState<ParkingEntity[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchParkings = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            setParkings(await getParkingsUseCase.execute());
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudieron cargar los proyectos");
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchParkings();
    }, [fetchParkings]);

    return { parkings, isLoading, error, fetchParkings };
}
