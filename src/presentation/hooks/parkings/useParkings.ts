import { ParkingEntity } from "../../../domain/entities/parking.entity";
import { getParkingsUseCase } from "../../di/parkings";
import { useAsyncResource } from "../shared/useAsyncResource";

export function useParkings() {
    const resource = useAsyncResource<ParkingEntity[]>("all", () => getParkingsUseCase.execute(), []);
    const error = resource.error === undefined
        ? null
        : resource.error instanceof Error ? resource.error.message : "No se pudieron cargar los proyectos";

    return {
        parkings: resource.data,
        isLoading: resource.loading,
        error,
        fetchParkings: resource.reload,
    };
}
