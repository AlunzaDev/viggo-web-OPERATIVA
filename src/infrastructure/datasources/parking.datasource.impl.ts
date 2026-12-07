import { ParkingDatasource } from "../../domain/datasources/parking.datasource";
import { ParkingEntity } from "../../domain/entities/parking.entity";
import { api } from "../http/axios.instance";
import { getApiErrorMessage } from "../http/api-contracts";
import { normalizeProjectCollection } from "./parking.mapper";

export class ParkingDatasourceImpl implements ParkingDatasource {
    async getAll(): Promise<ParkingEntity[]> {
        try {
            const { data } = await api.get<{ proyectos?: unknown[] } | unknown[]>("/api/proyectos");
            return normalizeProjectCollection(data).map((parking) =>
                ParkingEntity.fromObject(parking),
            );
        } catch (error: unknown) {
            const errorMessage = getApiErrorMessage(error);
            if (errorMessage) {
                throw new Error(errorMessage);
            }
            throw new Error("Ocurrio un error inesperado al listar proyectos");
        }
    }
}
